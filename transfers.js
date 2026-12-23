const transferRosters = new Map();
const transferPlayerOrigins = new Map();
const transferRatingPoints = new Map();
const appliedTransferWindows = new WeakSet();

function getCurrentRoster(team) {
  const roster = gameMode === "transfer" ? transferRosters.get(team) : undefined;
  return roster ?? recordedRosters[team] ?? {};
}

function getPlayerOrigin(team, name) {
  if (gameMode !== "transfer") return team;
  return transferPlayerOrigins.get(playerKey({ team, name })) ?? team;
}

function transferStrength(team) {
  if (gameMode !== "transfer") return 0;
  return (transferRatingPoints.get(team) ?? 0) / 500;
}

function eligibleTransferPlayers(team) {
  const roster = getCurrentRoster(team);
  return Object.keys(positionNames).flatMap(position =>
    (roster[position] ?? [])
      .filter(name => typeof name === "string" && name.trim() && !/^(골키퍼|수비수|미드필더|공격수)\s*\d+$/.test(name))
      .map(name => ({ name, position }))
  );
}

function planTransferWindow(result) {
  if (gameMode !== "transfer") return [];
  if (result.transfers) return result.transfers;

  const currentRanks = new Map(result.ranking.map((team, index) => [team, 1 - index / allTeams.length]));
  const previousFinishes = progress.seasonResults.at(-2)?.finishes;
  const schools = allTeams.map(team => {
    const originalSize = Object.values(recordedRosters[team] ?? {}).flat().length;
    const minimumRoster = Math.max(1, Math.ceil(originalSize * 0.65));
    const attraction = 0.30 * (schoolPrestige(team) / 0.08)
      + 0.20 * (previousSeasonStrength(team) / 24)
      + 0.10 * ((previousFinishes?.get(team) ?? 0) / 4)
      + 0.20 * (currentRanks.get(team) ?? 0)
      + 0.20 * ((result.finishes.get(team) ?? 0) / 4);
    return {
      team, attraction, minimumRoster, players: eligibleTransferPlayers(team), recruited: false, released: false
    };
  });

  const limit = 3 + Math.floor(Math.random() * 4);
  const moves = [];
  const movedPlayers = new Set();
  while (moves.length < limit) {
    const candidates = [];
    for (const source of schools) {
      if (source.released || source.players.length <= source.minimumRoster) continue;
      for (const player of source.players) {
        if (movedPlayers.has(player)) continue;
        const sourceDepth = source.players.filter(({ position }) => position === player.position).length;
        // Thin positions can still see movement over a long career, but less often.
        const releaseWeight = sourceDepth > 1 ? 1 : 0.35;
        for (const target of schools) {
          if (target === source || target.recruited || target.players.some(({ name }) => player.name === name)) continue;
          const targetDepth = target.players.filter(({ position }) => position === player.position).length;
          const vacancy = targetDepth < formation[player.position] ? 0.20 : 0;
          const appeal = Math.max(0.10, 0.48 + 0.80 * (target.attraction - source.attraction) + vacancy);
          const playingTime = Math.min(1, formation[player.position] / (targetDepth + 1));
          const weight = (0.25 + target.attraction) ** 2 * appeal * releaseWeight * playingTime;
          candidates.push({ source, target, player, weight });
        }
      }
    }
    if (!candidates.length) break;

    const { source, target, player } = drawTransfer(candidates);
    const originalTeam = getPlayerOrigin(source.team, player.name);
    moves.push({ name: player.name, position: player.position, source: source.team, target: target.team, originalTeam });
    movedPlayers.add(player);
    source.released = true;
    source.players.splice(source.players.indexOf(player), 1);
    target.recruited = true;
    target.players.push(player);
  }
  return moves;
}

function drawTransfer(candidates) {
  const total = candidates.reduce((sum, { weight }) => sum + weight, 0);
  let roll = Math.random() * total;
  for (const candidate of candidates) {
    roll -= candidate.weight;
    if (roll < 0) return candidate;
  }
  return candidates.at(-1);
}

function applyTransferWindow(result) {
  if (gameMode !== "transfer" || !result.transfers || appliedTransferWindows.has(result)) return;
  for (const move of result.transfers) applyPlayerMove(move);
  appliedTransferWindows.add(result);
}

function applyPlayerMove({ source, target, name, position }) {
  const sourceRoster = getCurrentRoster(source);
  const targetRoster = getCurrentRoster(target);
  const originalTeam = getPlayerOrigin(source, name);
  const storyAbility = getStoryAbility(originalTeam, name);
  // Measure the move against the player's original ability so later moves cancel earlier ones.
  const points = playerAbility({ team: originalTeam, name, position, storyAbility }) - 30;
  transferRosters.set(source, { ...sourceRoster, [position]: sourceRoster[position].filter(playerName => playerName !== name) });
  transferRosters.set(target, { ...targetRoster, [position]: [...(targetRoster[position] ?? []), name] });
  transferPlayerOrigins.delete(playerKey({ team: source, name }));
  if (target !== originalTeam) transferPlayerOrigins.set(playerKey({ team: target, name }), originalTeam);
  transferRatingPoints.set(source, (transferRatingPoints.get(source) ?? 0) - points);
  transferRatingPoints.set(target, (transferRatingPoints.get(target) ?? 0) + points);
}
