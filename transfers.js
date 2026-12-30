const transferRosters = new Map();
const transferPlayerOrigins = new Map();
const transferRatingPoints = new Map();
const appliedTransferWindows = new WeakSet();
const midseasonTransferRounds = { first: 16, last: 20 };
const midseasonClubLimit = 2;
const midseasonInvestmentChance = 0.07;

function transfersEnabled() {
  return gameMode === "transfer" || gameMode === "league";
}

function getCurrentRoster(team) {
  const roster = transfersEnabled() ? transferRosters.get(team) : undefined;
  return roster ?? recordedRosters[team] ?? {};
}

function getPlayerOrigin(team, name) {
  if (!transfersEnabled()) return team;
  return transferPlayerOrigins.get(playerKey({ team, name })) ?? team;
}

function transferStrength(team) {
  if (!transfersEnabled()) return 0;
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

function runMidseasonTransferRound(state) {
  const round = state.playedMatchdays;
  if (round < midseasonTransferRounds.first || round > midseasonTransferRounds.last) return;
  const market = state.midseasonTransfers ??= [];
  if (market.some(window => window.round === round)) return;

  const earlierMoves = market.flatMap(window => window.transfers);
  const moved = new Set(earlierMoves.map(move => playerKey({ team: move.originalTeam, name: move.name })));
  const departures = new Map();
  const arrivals = new Map();
  for (const { source, target } of earlierMoves) {
    departures.set(source, (departures.get(source) ?? 0) + 1);
    arrivals.set(target, (arrivals.get(target) ?? 0) + 1);
  }

  const clubs = state.conferences.flatMap((_, conference) => {
    const standings = conferenceStandings(state, conference);
    return standings.map(({ team }, index) => ({
      team,
      prestige: schoolPrestige(team) / 0.08,
      standing: 1 - index / Math.max(1, standings.length - 1),
      lowerHalf: index >= standings.length / 2
    }));
  });
  const lastBalances = progress.seasonResults[progress.season - 2]?.midseasonBudgetBalances;
  const budgets = state.midseasonBudgets ??= new Map(clubs.map(({ team, prestige, standing }) => {
    const carried = Math.min(130, Math.round((lastBalances?.get(team) ?? 0) * 0.25));
    const income = 95 + 145 * standing + 180 * prestige + 120 * previousSeasonStrength(team) / 24;
    return [team, Math.round(income) + carried];
  }));

  const window = { round, transfers: [] };
  const before = conferencePowerRankings(state);
  function sign({ weight, ...move }) {
    applyPlayerMove(move);
    budgets.set(move.source, budgets.get(move.source) + move.fee);
    budgets.set(move.target, budgets.get(move.target) - move.fee);
    moved.add(playerIdentityKey(move));
    departures.set(move.source, (departures.get(move.source) ?? 0) + 1);
    arrivals.set(move.target, (arrivals.get(move.target) ?? 0) + 1);
    window.transfers.push(move);
  }

  const initialOffers = midseasonOffers(clubs, budgets, arrivals, departures, moved);
  if (!market.some(({ investment }) => investment) && Math.random() < midseasonInvestmentChance) {
    const amount = 360 + Math.floor(Math.random() * 181);
    const lowerClubs = new Set(clubs.filter(({ lowerHalf }) => lowerHalf).map(({ team }) => team));
    const offers = initialOffers.filter(({ target, fee, ability }) =>
      lowerClubs.has(target) && ability >= 60 && fee > budgets.get(target) && fee <= budgets.get(target) + amount);
    if (offers.length) {
      const offer = drawTransfer(offers.map(offer => ({
        ...offer, weight: (offer.ability - 55) ** 2
      })), Math.random);
      window.investment = { team: offer.target, amount };
      budgets.set(offer.target, budgets.get(offer.target) + amount);
      sign({ ...offer, sponsored: true });
    }
  }
  while (window.transfers.length < 2) {
    const offers = window.transfers.length ? midseasonOffers(clubs, budgets, arrivals, departures, moved) : initialOffers;
    const funded = offers.filter(({ target, fee }) => fee <= budgets.get(target));
    if (!funded.length) break;
    sign(drawTransfer(funded, Math.random));
  }
  if (window.transfers.length) window.power = { before, after: conferencePowerRankings(state) };
  market.push(window);
}

function midseasonOffers(clubs, budgets, arrivals, departures, moved) {
  const schools = clubs.map(club => ({
    ...club,
    positions: Object.fromEntries(Object.keys(formation).map(position => [position, getPositionPlayers(club.team, position)
      .map(player => ({ ...player, ability: playerAbility(player) })).sort((a, b) => b.ability - a.ability)])),
    roster: eligibleTransferPlayers(club.team)
  }));
  const targets = schools.filter(({ team, roster }) => {
    const originalSize = Object.values(recordedRosters[team] ?? {}).flat().length;
    return (arrivals.get(team) ?? 0) < midseasonClubLimit && roster.length < Math.max(11, originalSize + 3);
  });
  const offers = [];
  for (const { team: source, roster, positions, prestige } of schools) {
    if ((departures.get(source) ?? 0) >= midseasonClubLimit) continue;
    const originalSize = Object.values(recordedRosters[source] ?? {}).flat().length;
    if (roster.length <= Math.max(1, Math.ceil(originalSize * 0.60))) continue;
    for (const { name, position } of roster) {
      const originalTeam = getPlayerOrigin(source, name);
      const lineup = positions[position];
      if (moved.has(playerIdentityKey({ name, originalTeam })) || (position === "GK" && lineup.length === 1)) continue;
      const index = lineup.findIndex(player => player.name === name);
      const currentAbility = lineup[index].ability;
      const starterPremium = index < formation[position] ? 1.28 : 1;
      const fee = Math.round((35 + Math.max(0, currentAbility - 38) ** 1.6) * starterPremium * (1 + 0.3 * prestige));
      for (const target of targets) {
        if (target.team === source || target.roster.some(player => player.name === name)) continue;
        const weakestStarter = target.positions[position][formation[position] - 1]?.ability ?? 40;
        const ability = playerAbility({ name, team: target.team, originalTeam, storyAbility: getStoryAbility(target.team, name, originalTeam) });
        const improvement = ability - weakestStarter;
        if (improvement <= 0) continue;
        const spendingPower = 0.65 + budgets.get(target.team) / 150;
        const weight = spendingPower ** 2 * (0.8 + target.prestige) * improvement;
        offers.push({ source, target: target.team, name, position, originalTeam, ability, fee, weight });
      }
    }
  }
  return offers;
}

function planTransferWindow(result) {
  if (!transfersEnabled()) return [];
  if (result.transfers) return result.transfers;

  const isLeague = gameMode === "league";
  const random = isLeague ? leagueTransferRandom(result) : Math.random;
  const schoolLimit = isLeague ? 3 : 1;
  const currentRanks = new Map(result.ranking.map((team, index) => [team, 1 - index / allTeams.length]));
  const previousFinishes = progress.seasonResults.at(-2)?.finishes;
  const schools = allTeams.map(team => {
    const originalSize = Object.values(recordedRosters[team] ?? {}).flat().length;
    const minimumRoster = Math.max(1, Math.ceil(originalSize * (isLeague ? 0.60 : 0.65)));
    const maximumRoster = isLeague ? Math.max(11, originalSize + 3) : Infinity;
    const attraction = 0.30 * (schoolPrestige(team) / 0.08)
      + 0.20 * (previousSeasonStrength(team) / 24)
      + 0.10 * ((previousFinishes?.get(team) ?? 0) / 4)
      + 0.20 * (currentRanks.get(team) ?? 0)
      + 0.20 * ((result.finishes.get(team) ?? 0) / 4);
    const players = eligibleTransferPlayers(team);
    const depth = Object.fromEntries(Object.keys(positionNames).map(position =>
      [position, players.filter(player => player.position === position).length]
    ));
    return { team, attraction, minimumRoster, maximumRoster, players, depth, recruited: 0, released: 0 };
  });

  const limit = isLeague ? 18 + Math.floor(random() * 11) : 3 + Math.floor(random() * 4);
  const moves = [];
  const movedPlayers = new Set();
  while (moves.length < limit) {
    const candidates = [];
    for (const source of schools) {
      if (source.released >= schoolLimit || source.players.length <= source.minimumRoster) continue;
      for (const player of source.players) {
        if (movedPlayers.has(player)) continue;
        const sourceDepth = source.depth[player.position];
        // Thin positions can still see movement over a long career, but less often.
        const releaseWeight = sourceDepth > 1 ? 1 : 0.35;
        for (const target of schools) {
          if (target === source || target.recruited >= schoolLimit || target.players.length >= target.maximumRoster
            || target.players.some(({ name }) => player.name === name)) continue;
          const targetDepth = target.depth[player.position];
          const vacancy = targetDepth < formation[player.position] ? 0.20 : 0;
          const appeal = Math.max(0.10, 0.48 + 0.80 * (target.attraction - source.attraction) + vacancy);
          const playingTime = Math.min(1, formation[player.position] / (targetDepth + 1));
          const weight = (0.25 + target.attraction) ** 2 * appeal * releaseWeight * playingTime;
          candidates.push({ source, target, player, weight });
        }
      }
    }
    if (!candidates.length) break;

    const { source, target, player } = drawTransfer(candidates, random);
    const originalTeam = getPlayerOrigin(source.team, player.name);
    moves.push({ name: player.name, position: player.position, source: source.team, target: target.team, originalTeam });
    movedPlayers.add(player);
    source.released++;
    source.depth[player.position]--;
    source.players.splice(source.players.indexOf(player), 1);
    target.recruited++;
    target.depth[player.position]++;
    target.players.push(player);
  }
  return moves;
}

function leagueTransferRandom(result) {
  // Reopening a finished season from an older save should give the same window.
  let state = progress.season;
  for (const { matches } of result.matchRounds) {
    for (const { score: [home, away] } of matches) {
      state = (Math.imul(state, 31) + 1 + home * 17 + away) >>> 0;
    }
  }
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function drawTransfer(candidates, random) {
  const total = candidates.reduce((sum, { weight }) => sum + weight, 0);
  let roll = random() * total;
  for (const candidate of candidates) {
    roll -= candidate.weight;
    if (roll < 0) return candidate;
  }
  return candidates.at(-1);
}

function applyTransferWindow(result) {
  if (!transfersEnabled() || !result.transfers || appliedTransferWindows.has(result)) return;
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
