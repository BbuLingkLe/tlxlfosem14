const league = document.querySelector("#league");
const leagueStart = document.querySelector("#league-start");
const leagueRound = document.querySelector("#league-round");
const leagueGroup = document.querySelector("#league-group");
const leagueStatus = document.querySelector("#league-status");
const leagueDetails = document.querySelector("#league-details");
const leagueQualified = document.querySelector("#league-qualified");
const knockout = document.querySelector("#knockout");
const knockoutNext = document.querySelector("#knockout-next");
const knockoutStatus = document.querySelector("#knockout-status");
const knockoutResults = document.querySelector("#knockout-results");
const stageNames = ["16강", "8강", "4강", "결승"];
let knockoutStages = [];

const pairings = [
  [[0, 3], [1, 2]],
  [[0, 2], [3, 1]],
  [[0, 1], [2, 3]]
];
let leagueGroups = [];
let roundsPlayed = 0;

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

function playMatch(match) {
  match.score = [goals(1.45), goals(1.45)];
}

function standings(group) {
  const records = new Map(group.teams.map(team => [team, {
    team, played: 0, points: 0, scored: 0, difference: 0
  }]));
  for (const { home, away, score } of group.rounds.flat()) {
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

function quarterfinalChance(opponentRank) {
  if (opponentRank <= 4) return 0.2;
  if (opponentRank <= 8) return 0.4;
  if (opponentRank <= 12) return 0.6;
  return 0.7;
}

function knockoutMatch(home, away, stage) {
  let homeChance = 0.5;
  if (stage === 1 && (home === coachTeam || away === coachTeam)) {
    const opponent = home === coachTeam ? away : home;
    const chance = quarterfinalChance(ranks.get(opponent) ?? Infinity);
    homeChance = home === coachTeam ? chance : 1 - chance;
  }

  const homeWins = Math.random() < homeChance;
  const first = goals(1.45);
  const second = goals(1.45);
  const high = Math.max(first, second);
  const low = Math.min(first, second);
  return { home, away, score: homeWins ? [high, low] : [low, high], winner: homeWins ? home : away };
}

function firstKnockoutPairs() {
  const qualified = leagueGroups.map(group => standings(group).slice(0, 2).map(record => record.team));
  return [0, 2, 4, 6, 1, 3, 5, 7].map(index =>
    [qualified[index][0], qualified[index ^ 1][1]]
  );
}

function renderKnockout(leagueComplete) {
  knockout.hidden = !leagueComplete;
  if (!leagueComplete) return;

  const stage = knockoutStages.length;
  const complete = stage === stageNames.length;
  knockoutNext.disabled = complete;
  knockoutNext.textContent = complete ? "대회 종료" : `${stageNames[stage]} 진행`;
  knockoutStatus.textContent = complete
    ? `우승 · ${knockoutStages.at(-1)[0].winner}`
    : stage ? `${stageNames[stage - 1]} 결과 확정` : "조별리그 상위 16팀이 토너먼트에 진출했어요.";

  knockoutResults.replaceChildren();
  knockoutStages.forEach((matches, index) => {
    const round = document.createElement("section");
    round.className = "knockout-stage league-schedule";
    round.append(leagueElement("h4", stageNames[index]));
    const list = document.createElement("ul");
    for (const { home, away, score, winner } of matches) {
      const row = document.createElement("li");
      const result = score[0] === score[1] ? `${score.join(" : ")} · 승부차기` : score.join(" : ");
      row.append(
        leagueElement("span", home, home === coachTeam ? "hanbit" : ""),
        leagueElement("strong", result),
        leagueElement("span", away, away === coachTeam ? "hanbit" : ""),
        leagueElement("small", `${winner} 승`)
      );
      list.append(row);
    }
    round.append(list);
    knockoutResults.append(round);
  });
}

function leagueElement(tag, value, className = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  return element;
}

function renderLeague(drawComplete, showOriginal) {
  const started = leagueGroups.length > 0;
  leagueStart.hidden = !drawComplete || showOriginal || started;
  league.hidden = !started || showOriginal;
  if (league.hidden) return;

  const complete = roundsPlayed === pairings.length;
  leagueRound.disabled = complete;
  leagueRound.textContent = complete ? "조별리그 종료" : `${roundsPlayed + 1}라운드 진행`;
  const hanbit = leagueGroups.find(group => group.teams.includes(coachTeam));
  const hanbitPlace = standings(hanbit).findIndex(record => record.team === coachTeam) + 1;
  leagueStatus.textContent = complete
    ? `한빛고 ${hanbit.letter}조 ${hanbitPlace}위 · ${hanbitPlace <= 2 ? "16강 진출" : "조별리그 탈락"}`
    : `${roundsPlayed}/3라운드 완료 · 한빛고 ${hanbit.letter}조`;

  const group = leagueGroups[Number(leagueGroup.value)];
  const table = document.createElement("table");
  table.append(leagueElement("caption", `${group.letter}조 순위표`));
  const head = table.createTHead().insertRow();
  for (const label of ["순위", "학교", "경기", "득점", "득실", "승점"]) {
    const cell = leagueElement("th", label);
    cell.scope = "col";
    head.append(cell);
  }
  const body = table.createTBody();
  standings(group).forEach((record, index) => {
    const row = body.insertRow();
    if (record.team === coachTeam) row.className = "hanbit";
    const position = roundsPlayed ? index + 1 : "–";
    const difference = record.difference > 0 ? `+${record.difference}` : record.difference;
    for (const value of [position, record.team, record.played, record.scored, difference, record.points]) {
      row.append(leagueElement("td", value));
    }
  });
  const schedule = document.createElement("div");
  schedule.className = "league-schedule";
  schedule.append(leagueElement("h3", `${group.letter}조 경기 일정`));
  group.rounds.forEach((matches, index) => {
    schedule.append(leagueElement("h4", `${index + 1}라운드`));
    const list = document.createElement("ul");
    for (const { home, away, score } of matches) {
      const row = document.createElement("li");
      const result = score ? score.join(" : ") : "예정";
      row.append(
        leagueElement("span", home, home === coachTeam ? "hanbit" : ""),
        leagueElement("strong", result),
        leagueElement("span", away, away === coachTeam ? "hanbit" : "")
      );
      list.append(row);
    }
    schedule.append(list);
  });
  leagueDetails.replaceChildren(table, schedule);
  renderKnockout(complete);
  leagueQualified.hidden = !complete;
  if (complete) {
    const list = document.createElement("ul");
    for (const group of leagueGroups) {
      const [first, second] = standings(group);
      list.append(leagueElement("li", `${group.letter}조 · ${first.team}, ${second.team}`));
    }
    leagueQualified.replaceChildren(leagueElement("h3", "16강 진출팀"), list);
  }
}

leagueStart.addEventListener("click", () => {
  leagueGroups = [...letters].map((letter, index) => {
    const teams = draws.map(pot => pot[index]);
    const rounds = pairings.map(round => round.map(([home, away]) => ({
      home: teams[home], away: teams[away], score: null
    })));
    const lotOrder = new Map(shuffled(teams).map((team, index) => [team, index]));
    return { letter, teams, rounds, lotOrder };
  });
  const hanbitGroup = leagueGroups.find(group => group.teams.includes(coachTeam));
  hanbitGroup.plannedRounds = planHanbitMatches(hanbitGroup);
  leagueGroup.replaceChildren(...leagueGroups.map(({ letter, teams }, index) => {
    const option = leagueElement("option", `${letter}조${teams.includes(coachTeam) ? " · 한빛고" : ""}`);
    option.value = String(index);
    return option;
  }));
  leagueGroup.value = String(leagueGroups.findIndex(group => group.teams.includes(coachTeam)));
  renderLeague(true, false);
  document.querySelector("#league-title").focus();
});

leagueRound.addEventListener("click", () => {
  for (const group of leagueGroups) {
    group.rounds[roundsPlayed].forEach((match, index) => {
      if (group.plannedRounds) {
        match.score = group.plannedRounds[roundsPlayed][index].score;
      } else {
        playMatch(match);
      }
    });
  }
  roundsPlayed++;
  renderLeague(true, false);
});

leagueGroup.addEventListener("change", () => renderLeague(true, false));

knockoutNext.addEventListener("click", () => {
  const stage = knockoutStages.length;
  let pairs = firstKnockoutPairs();
  if (stage > 0) {
    const winners = knockoutStages[stage - 1].map(match => match.winner);
    pairs = [];
    for (let index = 0; index < winners.length; index += 2) {
      pairs.push([winners[index], winners[index + 1]]);
    }
  }
  knockoutStages.push(pairs.map(([home, away]) => knockoutMatch(home, away, stage)));
  renderKnockout(true);
});
