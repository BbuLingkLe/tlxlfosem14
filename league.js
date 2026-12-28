const leagueStart = document.querySelector("#league-start");
const leagueRound = document.querySelector("#league-round");
const leagueGroup = document.querySelector("#league-group");
const leagueStatus = document.querySelector("#league-status");
const leagueDetails = document.querySelector("#league-details");
const leagueQualified = document.querySelector("#league-qualified");
const knockoutNext = document.querySelector("#knockout-next");
const knockoutStatus = document.querySelector("#knockout-status");
const knockoutResults = document.querySelector("#knockout-results");
const knockoutRounds = document.querySelector("#knockout-rounds");
const tournamentRanking = document.querySelector("#tournament-ranking");
const rankingUpdate = document.querySelector("#ranking-update");
const rankingTable = document.querySelector("#ranking-table");
const stageNames = ["16강", "8강", "4강", "결승"];
const cupMatchRoundLabels = ["조별 1라운드", "조별 2라운드", "조별 3라운드", ...stageNames.slice(0, 3), "결승·3·4위전"];

const hyesin = "강원 혜신외고";
const hyesinWinChance = 0.88;
const knockoutStrengths = new Map([
  ["서울 중앙고", 0.14],
  ["서울 삼성공고", 0.22],
  ["서울 한빛고", 0.17]
]);
// Calibrated separately for semifinal appearances and tournament titles.
const drawEarlyRoundsBonuses = new Map([
  [hyesin, 9.14],
  ["경기 혜강공고", 7.89],
  ["서울 중앙고", 6.35],
  ["서울 한빛고", 7.26],
  ["서울 태양고", 5.14]
]);
const drawFinalRoundsBonuses = new Map([
  [hyesin, 1.10],
  ["경기 혜강공고", 0.10],
  ["서울 중앙고", -0.89],
  ["서울 한빛고", -0.12],
  ["서울 태양고", -0.23]
]);
const drawGroupFavoriteBonus = 0.34;
// Verified standout players in the current tournament rosters.
const standoutPlayers = new Map([
  ["서울 중앙고", ["문재혁", "차이현", "류시온"]],
  ["경남 부산고", ["문보민"]],
  ["서울 태양고", ["한태양"]],
  ["경기 혜강공고", ["함승민", "정우성", "남궁연", "성진우"]],
  ["서울 한빛고", ["김성우", "이유현"]]
]);

const pairings = [
  [[0, 3], [1, 2]],
  [[0, 2], [3, 1]],
  [[0, 1], [2, 3]]
];
const leagueRoundOptions = document.querySelector("#league-rounds");
const leagueRoundButtons = pairings.map((_, index) => {
  const button = leagueElement("button", `${index + 1}라운드`);
  button.type = "button";
  button.setAttribute("aria-controls", "league-details");
  button.addEventListener("click", () => {
    progress.selectedLeagueRound = index;
    renderLeague();
  });
  leagueRoundOptions.append(button);
  return button;
});

function goals(expected) {
  const limit = Math.exp(-expected);
  let roll = Math.random();
  let count = 0;
  while (roll > limit) {
    count++;
    roll *= Math.random();
  }
  return count;
}

function previousSeasonStrength(team) {
  const rank = progress.ranks.get(team);
  return rank === undefined ? 0 : (progress.ranks.size + 1 - rank) * 24 / progress.ranks.size;
}

function schoolPrestige(team) {
  const foundingRank = firstSeasonRanks.get(team) ?? 25;
  const historicalStanding = (25 - foundingRank) / 24;
  const lastCompleted = progress.season - 1;
  const previousSeasons = progress.seasonResults.slice(Math.max(0, lastCompleted - 4), lastCompleted);
  const tournamentRecord = previousSeasons.reduce((total, result) => total + (result.finishes.get(team) ?? 0), 0);
  return 0.04 * historicalStanding + 0.04 * tournamentRecord / (4 * Math.max(1, previousSeasons.length));
}

function knockoutStrength(team) {
  const originalRank = firstSeasonRanks.get(team) ?? Infinity;
  const topTenBonus = Math.max(0, 11 - originalRank) * 0.005;
  return topTenBonus + (knockoutStrengths.get(team) ?? 0);
}

function drawKnockoutRating(team, bonuses) {
  const currentStrength = (standoutPlayers.get(team)?.length ?? 0) * 0.03
    + 0.0025 * previousSeasonStrength(team)
    + schoolPrestige(team)
    + knockoutStrength(team)
    + transferStrength(team);
  return 4 * currentStrength + (bonuses.get(team) ?? 0);
}

function limitWinChance(chance) {
  return Math.max(0.1, Math.min(0.9, chance));
}

function teamWinChance(home, away, stage) {
  if (progress.leagueMode === "draw" && stage !== undefined) {
    const bonuses = stage < 2 ? drawEarlyRoundsBonuses : drawFinalRoundsBonuses;
    const difference = drawKnockoutRating(away, bonuses) - drawKnockoutRating(home, bonuses);
    return 1 / (1 + Math.exp(difference));
  }
  const transferBonus = transferStrength(home) - transferStrength(away);
  if (home === hyesin || away === hyesin) {
    const chance = home === hyesin ? hyesinWinChance : 1 - hyesinWinChance;
    return limitWinChance(chance + transferBonus);
  }
  if (stage === 1 && (home === coachTeam || away === coachTeam)) {
    const opponent = home === coachTeam ? away : home;
    const chance = quarterfinalChance(progress.ranks.get(opponent) ?? Infinity);
    return limitWinChance((home === coachTeam ? chance : 1 - chance) + transferBonus);
  }

  const homeStandouts = standoutPlayers.get(home)?.length ?? 0;
  const awayStandouts = standoutPlayers.get(away)?.length ?? 0;
  const playerBonus = 0.03 * (homeStandouts - awayStandouts);
  const rankBonus = 0.0025 * (previousSeasonStrength(home) - previousSeasonStrength(away));
  const prestigeBonus = schoolPrestige(home) - schoolPrestige(away);
  const knockoutBonus = stage === undefined ? 0 : knockoutStrength(home) - knockoutStrength(away);
  const favoriteDifference = Number(drawEarlyRoundsBonuses.has(home)) - Number(drawEarlyRoundsBonuses.has(away));
  const groupBonus = progress.leagueMode === "draw" && stage === undefined ? drawGroupFavoriteBonus * favoriteDifference : 0;
  return limitWinChance(0.5 + playerBonus + rankBonus + prestigeBonus + knockoutBonus + groupBonus + transferBonus);
}

function lineupPositionAbility(team, position) {
  const count = formation[position];
  const best = getPositionPlayers(team, position).map(playerAbility).sort((a, b) => b - a).slice(0, count);
  // Unfilled places use the same 40 ability as the position names in the lineup.
  return 40 + best.reduce((total, ability) => total + ability - 40, 0) / count;
}

function lineupScoringRatings(team) {
  return {
    attack: 0.65 * lineupPositionAbility(team, "FW") + 0.35 * lineupPositionAbility(team, "MF"),
    defense: 0.8 * lineupPositionAbility(team, "DF") + 0.2 * lineupPositionAbility(team, "GK")
  };
}

function matchScoringRates(home, away) {
  const homeRatings = lineupScoringRatings(home);
  const awayRatings = lineupScoringRatings(away);
  function expectedGoals(attack, opponentDefense) {
    const attackingBonus = 0.12 * Math.max(0, attack - 45);
    const defendingPenalty = 0.04 * Math.max(0, opponentDefense - 45);
    return Math.max(0.6, 1.45 + attackingBonus - defendingPenalty);
  }
  return [
    expectedGoals(homeRatings.attack, awayRatings.defense),
    expectedGoals(awayRatings.attack, homeRatings.defense)
  ];
}

function scoreForWinner(home, away, homeWins, allowDraw) {
  const rates = matchScoringRates(home, away);
  const [winnerRate, loserRate] = homeWins ? rates : [rates[1], rates[0]];
  const first = goals(winnerRate);
  // An upset should not give the weaker attack the stronger team's scoring rate.
  const second = goals(Math.min(winnerRate, loserRate));
  const low = Math.min(first, second);
  let high = Math.max(first, second, allowDraw ? low : low + 1);
  const winner = homeWins ? home : away;
  const margin = high - low;
  if (winner === hyesin && margin > 3) {
    // Preserve the three-goal margin and soften the goals beyond it.
    high = low + 3 + Math.floor((margin - 3) / 5);
  }
  return homeWins ? [high, low] : [low, high];
}

function playMatch(match) {
  const hasHyesin = match.home === hyesin || match.away === hyesin;
  const drawChance = hasHyesin ? 0.08 : 0.25;
  let homeWin = teamWinChance(match.home, match.away);
  if (hasHyesin) {
    if (match.away === hyesin) homeWin -= drawChance;
  } else {
    homeWin *= 1 - drawChance;
  }

  const roll = Math.random();
  if (roll >= homeWin && roll < homeWin + drawChance) {
    const tiedGoals = goals(Math.min(...matchScoringRates(match.home, match.away)));
    match.score = [tiedGoals, tiedGoals];
  } else {
    match.score = scoreForWinner(match.home, match.away, roll < homeWin, false);
  }
}

function standings(group, throughRound = group.rounds.length) {
  const records = new Map(group.teams.map(team => [team, {
    team, played: 0, points: 0, scored: 0, difference: 0
  }]));
  for (const { home, away, score } of group.rounds.slice(0, throughRound).flat()) {
    if (!score) continue;
    const [homeGoals, awayGoals] = score;
    for (const [team, scored, conceded] of [[home, homeGoals, awayGoals], [away, awayGoals, homeGoals]]) {
      const record = records.get(team);
      record.played++;
      record.scored += scored;
      record.difference += scored - conceded;
      record.points += scored > conceded ? 3 : scored === conceded ? 1 : 0;
    }
  }
  return [...records.values()].sort((a, b) =>
    b.points - a.points || b.difference - a.difference || b.scored - a.scored ||
    group.lotOrder.get(a.team) - group.lotOrder.get(b.team)
  );
}

function planHanbitMatches(group) {
  const qualifies = Math.random() < 0.7;
  const rounds = group.rounds.map(round => round.map(match => ({ ...match })));
  const matches = rounds.flat();
  const simulatedGroup = { ...group, rounds };

  // Sample a complete group table that agrees with the qualification roll.
  for (let attempt = 0; attempt < 64; attempt++) {
    matches.forEach(playMatch);
    const inTopTwo = standings(simulatedGroup).slice(0, 2).some(record => record.team === coachTeam);
    if (inTopTwo === qualifies) return rounds;
  }

  // A sweep guarantees the intended outcome if sampling repeatedly misses.
  for (const match of matches) {
    if (match.home === coachTeam) match.score = qualifies ? [1, 0] : [0, 1];
    if (match.away === coachTeam) match.score = qualifies ? [0, 1] : [1, 0];
  }
  return rounds;
}

function planStoryboardMatches(group, qualifiers) {
  const rounds = group.rounds.map(round => round.map(match => ({ ...match })));
  const matches = rounds.flat();
  const simulatedGroup = { ...group, rounds };
  const qualified = new Set(qualifiers);

  for (let attempt = 0; attempt < 128; attempt++) {
    matches.forEach(playMatch);
    const topTwo = standings(simulatedGroup).slice(0, 2);
    if (topTwo.every(({ team }) => qualified.has(team))) return rounds;
  }

  // Cross-pair wins guarantee both qualifiers finish above the other teams.
  for (const match of matches) {
    const homeQualifies = qualified.has(match.home);
    if (homeQualifies !== qualified.has(match.away)) {
      match.score = scoreForWinner(match.home, match.away, homeQualifies, false);
    }
  }
  return rounds;
}

function quarterfinalChance(opponentRank) {
  if (opponentRank <= 4) return 0.35;
  if (opponentRank <= 8) return 0.55;
  if (opponentRank <= 12) return 0.7;
  return 0.8;
}

function knockoutMatch(home, away, stage) {
  const homeWins = Math.random() < teamWinChance(home, away, stage);
  return {
    home, away,
    score: scoreForWinner(home, away, homeWins, true),
    winner: homeWins ? home : away
  };
}

function firstKnockoutPairs() {
  const seeded = progress.leagueGroups.map(group => standings(group).slice(0, 2).map(record => ({
    team: record.team, group: group.letter
  })));
  const winners = shuffled(seeded.map(([first]) => first));
  const runners = seeded.map(([, second]) => second);
  for (let attempt = 0; attempt < 64; attempt++) {
    const opponents = shuffled(runners);
    if (winners.every((winner, index) => winner.group !== opponents[index].group)) {
      return winners.map((winner, index) => [winner.team, opponents[index].team]);
    }
  }
  const runnersByGroup = new Map(runners.map(runner => [runner.group, runner.team]));
  return winners.map((winner, index) => [winner.team, runnersByGroup.get(winners[(index + 1) % winners.length].group)]);
}

function storyboardMatch([home, away, homeGoals, awayGoals, decision]) {
  return {
    home, away, score: [homeGoals, awayGoals], decision,
    winner: decision === "연장승" || homeGoals > awayGoals ? home : away
  };
}

function nextKnockoutPairs(stage) {
  if (progress.leagueMode === "test") return storyboardRounds[stage].map(([home, away]) => [home, away]);
  if (stage === 0) return progress.roundOf16;
  const winners = progress.knockoutStages[stage - 1].map(match => match.winner);
  const pairs = [];
  for (let index = 0; index < winners.length; index += 2) {
    pairs.push([winners[index], winners[index + 1]]);
  }
  return pairs;
}

function bracketMatch(stage, index, pair, survivors) {
  const match = progress.knockoutStages[stage]?.[index];
  const countPerSide = 4 >> stage;
  const side = index < countPerSide ? "L" : "R";
  const localIndex = index % (countPerSide || 1);
  const fallback = stage === 3
    ? ["L1 승자", "R1 승자"]
    : [1, 2].map(offset => `${stageNames[stage - 1]} ${side}${localIndex * 2 + offset} 승자`);

  const card = document.createElement("li");
  const tied = match && match.score[0] === match.score[1];
  const matchLabel = stage === 3 ? "결승" : `${side}${localIndex + 1}`;
  const decision = tied ? match.decision ?? "승부차기" : match && stage === 2 && progress.leagueMode === "test" ? "합산" : "";
  card.append(leagueElement("small", decision ? `${matchLabel} · ${decision}` : matchLabel, "match-label"));
  (pair ?? fallback).forEach((team, position) => {
    const row = document.createElement("div");
    row.className = "bracket-team";
    if (pair) row.classList.add(survivors.has(team) ? "alive" : "eliminated");
    const name = leagueElement("span", team);
    if (pair) name.setAttribute("aria-label", `${team}, ${survivors.has(team) ? "생존" : "탈락"}`);
    const score = match?.score[position] ?? "–";
    row.append(name, leagueElement("strong", tied && match.winner === team ? `${score} ✓` : score));
    card.append(row);
  });
  if (match?.legs) {
    match.legs.forEach((leg, legIndex) => {
      const { home, away, score: [homeGoals, awayGoals] } = leg;
      const score = home === match.home ? [homeGoals, awayGoals] : [awayGoals, homeGoals];
      const row = leagueElement("small", `${legIndex + 1}차전 · ${score.join(" : ")}`, "match-label");
      row.setAttribute("aria-label", `${legIndex + 1}차전 ${home} ${homeGoals} 대 ${awayGoals} ${away}`);
      card.append(row, matchPlayerDetails(leg, `${legIndex + 1}차전 선수 기록`));
    });
  } else if (match) {
    card.append(matchPlayerDetails(match));
  }
  return card;
}

const knockoutStageButtons = stageNames.map((name, stage) => {
  const button = leagueElement("button", name);
  button.type = "button";
  button.setAttribute("aria-controls", "knockout-results");
  button.addEventListener("click", () => {
    progress.selectedKnockoutStage = stage;
    renderKnockout(true);
  });
  knockoutRounds.append(button);
  return button;
});

function thirdPlacePair() {
  if (progress.leagueMode === "test") return storyboardThirdPlace.slice(0, 2);
  return progress.knockoutStages[2].map(({ home, away, winner }) => winner === home ? away : home);
}

function renderThirdPlace(complete) {
  const section = document.createElement("section");
  const [home, away] = thirdPlacePair();
  const match = complete ? progress.knockoutStages[3][0].thirdPlace : null;
  const score = match ? match.score.join(" : ") : "예정";
  section.append(
    leagueElement("h4", "3·4위전", "bracket-title"),
    leagueElement("p", `${home} ${score} ${away}`, "league-rules")
  );
  if (match) {
    const decision = match.score[0] === match.score[1] ? " · 승부차기" : "";
    section.append(leagueElement("p", `3위 · ${match.winner}${decision}`, "league-rules"), matchPlayerDetails(match));
  }
  return section;
}

function renderKnockout(leagueComplete) {
  if (!leagueComplete) return;

  const stage = progress.knockoutStages.length;
  const complete = stage === stageNames.length;
  knockoutNext.disabled = complete;
  const nextLabel = stage === 3 ? "결승·3·4위전" : stageNames[stage];
  knockoutNext.textContent = complete ? "대회 종료" : `${nextLabel} 진행`;
  const survivors = new Set(complete ? [progress.knockoutStages.at(-1)[0].winner] : nextKnockoutPairs(stage).flat());
  knockoutStatus.textContent = complete
    ? `우승 · ${[...survivors][0]}`
    : `${stageNames[stage]} 대진 확정 · ${survivors.size}팀 생존`;

  knockoutStageButtons.forEach((button, index) => {
    button.setAttribute("aria-pressed", String(index === progress.selectedKnockoutStage));
  });
  const view = progress.selectedKnockoutStage;
  const pairs = view <= stage ? nextKnockoutPairs(view) : [];
  const sides = view === 3 ? [0] : [0, 1];
  knockoutResults.replaceChildren(...sides.map(side => {
    const column = document.createElement("section");
    const count = view === 3 ? 1 : 4 >> view;
    const list = document.createElement("ul");
    list.className = "bracket-matches";
    for (let index = side * count; index < (side + 1) * count; index++) {
      list.append(bracketMatch(view, index, pairs[index], survivors));
    }
    const heading = view === 3 ? "결승" : side === 0 ? "왼쪽" : "오른쪽";
    column.append(leagueElement("h4", heading, "bracket-title"), list);
    return column;
  }));
  if (view === 3 && stage >= 3) knockoutResults.append(renderThirdPlace(complete));
}

function playedMatchRounds() {
  if (progress.conferenceLeague) return conferencePlayedRounds(progress.conferenceLeague);
  const groupRounds = pairings.slice(0, progress.roundsPlayed).map((_, index) =>
    progress.leagueGroups.flatMap(group => group.rounds[index])
  );
  const knockoutRounds = progress.knockoutStages.map(stage =>
    stage.flatMap(match => match.legs ?? (match.thirdPlace ? [match.thirdPlace, match] : [match]))
  );
  return groupRounds.concat(knockoutRounds);
}

function labelMatchRounds(rounds, regularMatchdays = 0) {
  return rounds.map((matches, index) => {
    const label = regularMatchdays === 0 ? cupMatchRoundLabels[index]
      : index < regularMatchdays ? `정규리그 ${index + 1}라운드` : conferencePlayoffLabels[index - regularMatchdays];
    return { label, matches };
  });
}

function matchOutcome(match, team) {
  if (!match.score) return "예정";
  const own = match.home === team ? 0 : 1;
  const difference = match.score[own] - match.score[1 - own];
  return difference > 0 ? "승" : difference < 0 ? "패" : "무";
}

function matchResultBadge(outcome) {
  const badge = leagueElement("span", outcome, "match-result-badge");
  badge.dataset.outcome = outcome;
  return badge;
}

function collectRecentForm(rounds) {
  const form = new Map();
  for (const matches of rounds) {
    for (const match of matches) {
      if (!match.score) continue;
      for (const team of [match.home, match.away]) {
        if (!form.has(team)) form.set(team, []);
        const outcomes = form.get(team);
        outcomes.push(matchOutcome(match, team));
        if (outcomes.length > 5) outcomes.shift();
      }
    }
  }
  return form;
}

function addTeamFormHeading(table) {
  table.tHead.rows[0].cells[1].append(leagueElement("small", "최근 5경기", "team-form-heading"));
}

function appendTeamForm(cell, outcomes = []) {
  const form = leagueElement("div", outcomes.length ? "" : "–", "team-form");
  if (outcomes.length) form.title = "왼쪽부터 오래된 경기";
  form.append(...outcomes.map(matchResultBadge));
  cell.append(form);
}

function updatePlayerRankings() {
  const stage = progress.knockoutStages.length;
  const label = stage ? `${stageNames[stage - 1]} 후`
    : progress.roundsPlayed ? `조별리그 ${progress.roundsPlayed}라운드 후` : "첫 경기 대기";
  renderPlayerRankings(label, playedMatchRounds());
}

function calculateTournamentRanking() {
  const records = new Map(progress.leagueGroups.flatMap(group => group.teams.map(team => [
    team, { team, rating: 1500 + 2 * previousSeasonStrength(team) + 250 * schoolPrestige(team), difference: 0 }
  ])));
  const matchesByRound = playedMatchRounds();

  for (const matches of matchesByRound) {
    for (const { home, away, score, winner } of matches) {
      const host = records.get(home);
      const guest = records.get(away);
      const difference = score[0] - score[1];
      const expected = 1 / (1 + 10 ** ((guest.rating - host.rating) / 400));
      const actual = difference ? Number(difference > 0) : winner ? (winner === home ? 0.65 : 0.35) : 0.5;
      const margin = 1 + Math.min(Math.max(Math.abs(difference) - 1, 0), 4) * 0.2;
      const change = 24 * margin * (actual - expected);
      host.rating += change;
      guest.rating -= change;
      host.difference += difference;
      guest.difference -= difference;
    }
  }
  return [...records.values()].sort((a, b) => b.rating - a.rating || b.difference - a.difference || a.team.localeCompare(b.team, "ko"));
}

function rankingMovement(previous, current) {
  if (previous === undefined) return "신규";
  const change = previous - current;
  return change > 0 ? `↑${change}` : change < 0 ? `↓${-change}` : "–";
}

function createRankingTable(label, columns) {
  const table = document.createElement("table");
  table.setAttribute("aria-label", label);
  const head = table.createTHead().insertRow();
  for (const title of columns) {
    const cell = leagueElement("th", title);
    cell.scope = "col";
    head.append(cell);
  }
  return table;
}

function appendRankingRow(body, team, values) {
  const row = body.insertRow();
  if (team === coachTeam) row.className = "hanbit";
  row.append(...values.map(value => leagueElement("td", value)));
  return row;
}

function renderTournamentRanking() {
  if (progress.roundsPlayed === 0) {
    rankingUpdate.textContent = "첫 경기 대기";
    rankingTable.replaceChildren();
    return;
  }
  const stage = progress.knockoutStages.length;
  const finished = stage === stageNames.length;
  rankingUpdate.textContent = stage ? `${stageNames[stage - 1]} 후` : `조별 ${progress.roundsPlayed}R 후`;
  const table = createRankingTable("작년 전국 랭킹과 이번 대회 랭킹 비교", ["현재", "학교", "작년", "변화", "골득실"]);
  addTeamFormHeading(table);
  const form = collectRecentForm(playedMatchRounds());
  const body = table.createTBody();
  let position = 1;
  const records = calculateTournamentRanking();
  records.forEach((record, index) => {
    const previous = records[index - 1];
    if (finished || !previous || record.rating !== previous.rating || record.difference !== previous.difference) {
      position = index + 1;
    }
    const lastYear = progress.ranks.get(record.team);
    const difference = record.difference > 0 ? `+${record.difference}` : record.difference;
    const row = appendRankingRow(body, record.team, [
      `${position}위`, record.team, lastYear ? `${lastYear}위` : "미랭크", rankingMovement(lastYear, position), difference
    ]);
    appendTeamForm(row.cells[1], form.get(record.team));
  });
  renderPagedTable(rankingTable, table);
}

function leagueElement(tag, value, className = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  return element;
}

function renderLeague() {
  const started = progress.leagueGroups.length > 0;
  if (!started) return;

  const complete = progress.roundsPlayed === pairings.length;
  leagueRound.hidden = complete;
  document.querySelector("#open-knockout").hidden = !complete;
  leagueRoundButtons.forEach((button, index) =>
    button.setAttribute("aria-pressed", String(index === progress.selectedLeagueRound))
  );
  leagueRound.textContent = complete ? "조별리그 종료" : `${progress.roundsPlayed + 1}라운드 진행`;
  const hanbit = progress.leagueGroups.find(group => group.teams.includes(coachTeam));
  const isStoryboard = progress.leagueMode === "test";
  document.querySelector("#storyboard-note").hidden = !isStoryboard;
  const hanbitPlace = standings(hanbit).findIndex(record => record.team === coachTeam) + 1;
  const progressLabel = `${progress.roundsPlayed}/${pairings.length}라운드 완료 · 한빛고 ${hanbit.letter}조`;
  const finalStatus = `한빛고 ${hanbit.letter}조 ${hanbitPlace}위 · ${hanbitPlace <= 2 ? "16강 진출" : "조별리그 탈락"}`;
  leagueStatus.textContent = complete ? finalStatus : progressLabel;

  const group = progress.leagueGroups[progress.selectedLeagueGroup];
  const standingsRound = Math.min(progress.selectedLeagueRound + 1, progress.roundsPlayed);
  const standingsLabel = standingsRound ? `${standingsRound}라운드 종료 순위표` : "경기 전 순위표";
  const table = document.createElement("table");
  table.append(leagueElement("caption", `${group.letter}조 · ${standingsLabel}`));
  const head = table.createTHead().insertRow();
  for (const label of ["순위", "학교", "경기", "득점", "득실", "승점"]) {
    const cell = leagueElement("th", label);
    cell.scope = "col";
    head.append(cell);
  }
  addTeamFormHeading(table);
  const form = collectRecentForm(group.rounds.slice(0, standingsRound));
  const body = table.createTBody();
  standings(group, standingsRound).forEach((record, index) => {
    const row = body.insertRow();
    if (record.team === coachTeam) row.className = "hanbit";
    const position = standingsRound ? index + 1 : "–";
    const difference = record.difference > 0 ? `+${record.difference}` : record.difference;
    for (const value of [position, record.team, record.played, record.scored, difference, record.points]) {
      row.append(leagueElement("td", value));
    }
    appendTeamForm(row.cells[1], form.get(record.team));
  });
  const schedule = document.createElement("div");
  schedule.className = "league-schedule";
  schedule.append(leagueElement("h3", `${group.letter}조 · ${progress.selectedLeagueRound + 1}라운드`));
  const list = document.createElement("ul");
  for (const match of group.rounds[progress.selectedLeagueRound]) {
    const { home, away, score } = match;
    const row = document.createElement("li");
    row.append(
      leagueElement("span", home, home === coachTeam ? "hanbit" : ""),
      leagueElement("strong", score ? score.join(" : ") : "예정"),
      leagueElement("span", away, away === coachTeam ? "hanbit" : "")
    );
    if (match.playerStats) row.append(matchPlayerDetails(match));
    list.append(row);
  }
  schedule.append(list);
  leagueDetails.replaceChildren(table, schedule);
  renderKnockout(complete);
  renderTournamentRanking();
  updatePlayerRankings();
  leagueQualified.hidden = !complete;
  if (complete) {
    const pools = document.createElement("div");
    pools.className = "qualifier-pools";
    const labels = isStoryboard ? ["원작 진출팀"] : ["1시드 · 조 1위", "2시드 · 조 2위"];
    for (const [index, label] of labels.entries()) {
      const pool = document.createElement("section");
      const list = document.createElement("ul");
      progress.leagueGroups.forEach((group, groupIndex) => {
        const teams = isStoryboard ? storyboardQualifiers[groupIndex].join(", ") : standings(group)[index].team;
        list.append(leagueElement("li", `${group.letter}조 · ${teams}`));
      });
      pool.append(leagueElement("h4", label), list);
      pools.append(pool);
    }
    document.querySelector("#league-qualified-pools").replaceChildren(pools);
  }
}

function startLeague(mode) {
  progress.leagueMode = mode;
  progress.selectedLeagueRound = 0;
  progress.leagueGroups = [...letters].map((letter, index) => {
    const teams = progress.leagueMode !== "draw" ? [...original[index]] : progress.draws.map(pot => pot[index]);
    const rounds = pairings.map(round => round.map(([home, away]) => ({
      home: teams[home], away: teams[away], score: null, archiveLabel: `${letter}조`
    })));
    const lotOrder = new Map(shuffled(teams).map((team, index) => [team, index]));
    const group = { letter, teams, rounds, lotOrder };
    if (progress.leagueMode === "test") group.plannedRounds = planStoryboardMatches(group, storyboardQualifiers[index]);
    return group;
  });
  const hanbitGroup = progress.leagueGroups.find(group => group.teams.includes(coachTeam));
  if (progress.leagueMode !== "test") hanbitGroup.plannedRounds = planHanbitMatches(hanbitGroup);
  progress.selectedLeagueGroup = progress.leagueGroups.indexOf(hanbitGroup);
  renderLeagueGroupOptions();
  render();
  showScreen("league");
  markGameChanged();
}

function renderLeagueGroupOptions() {
  leagueGroup.replaceChildren(...progress.leagueGroups.map(({ letter, teams }, index) => {
    const option = leagueElement("option", `${letter}조${teams.includes(coachTeam) ? " · 한빛고" : ""}`);
    option.value = String(index);
    return option;
  }));
  leagueGroup.value = String(progress.selectedLeagueGroup);
}

leagueRound.addEventListener("click", () => {
  for (const group of progress.leagueGroups) {
    group.rounds[progress.roundsPlayed].forEach((match, index) => {
      if (group.plannedRounds) {
        match.score = group.plannedRounds[progress.roundsPlayed][index].score;
      } else {
        playMatch(match);
      }
      recordPlayerStats(match);
    });
  }
  progress.selectedLeagueRound = progress.roundsPlayed;
  progress.roundsPlayed++;
  if (progress.roundsPlayed === pairings.length) {
    progress.roundOf16 = progress.leagueMode === "test" ? nextKnockoutPairs(0) : firstKnockoutPairs();
    render();
  } else {
    renderLeague();
  }
  recordGameRound();
});

leagueGroup.addEventListener("change", () => {
  progress.selectedLeagueGroup = Number(leagueGroup.value);
  renderLeague();
});

knockoutNext.addEventListener("click", () => {
  const stage = progress.knockoutStages.length;
  const matches = progress.leagueMode === "test"
    ? storyboardRounds[stage].map(storyboardMatch)
    : nextKnockoutPairs(stage).map(([home, away]) => knockoutMatch(home, away, stage));
  matches.forEach((match, index) => {
    if (progress.leagueMode === "test" && stage === 2) {
      match.legs = storyboardSemifinalLegs.map((leg, legIndex) => ({
        ...storyboardMatch(leg[index]), archiveLabel: `4강 ${legIndex + 1}차전`
      }));
      match.legs.forEach(recordPlayerStats);
    } else {
      recordPlayerStats(match);
    }
    if (stage === 3) {
      match.thirdPlace = progress.leagueMode === "test"
        ? storyboardMatch(storyboardThirdPlace)
        : knockoutMatch(...thirdPlacePair(), stage);
      match.archiveLabel = "결승";
      match.thirdPlace.archiveLabel = "3·4위전";
      recordPlayerStats(match.thirdPlace);
    }
  });
  progress.knockoutStages.push(matches);
  progress.selectedKnockoutStage = stage;
  renderKnockout(true);
  renderTournamentRanking();
  updatePlayerRankings();
  if (progress.knockoutStages.length === stageNames.length) {
    const final = progress.knockoutStages.at(-1)[0];
    const finishes = new Map(allTeams.map(team => [team, 0]));
    progress.knockoutStages.forEach((matches, index) => {
      for (const match of matches) {
        finishes.set(match.home, index + 1);
        finishes.set(match.away, index + 1);
      }
    });
    // The champion gets full prestige credit, with smaller shares for earlier exits.
    const finishPoints = [0, 0.5, 1, 2, 3];
    for (const [team, round] of finishes) finishes.set(team, finishPoints[round]);
    finishes.set(final.winner, 4);
    finishes.set(final.thirdPlace.winner, 2.5);
    const rounds = playedMatchRounds();
    const players = [...collectPlayerTotals(rounds.flat()).values()];
    const result = {
      awards: tournamentAwards(players),
      players,
      matchRounds: labelMatchRounds(rounds),
      mode: progress.leagueMode,
      champion: final.winner,
      runnerUp: final.winner === final.home ? final.away : final.home,
      third: final.thirdPlace.winner,
      ranking: calculateTournamentRanking().map(record => record.team),
      finishes
    };
    progress.seasonResults.push(result);
    if (gameMode === "transfer") {
      result.transfers = planTransferWindow(result);
    }
    progress.selectedHistoryYear = progress.seasonResults.length - 1;
    renderSeasonProgress();
  }
  recordGameRound();
});
