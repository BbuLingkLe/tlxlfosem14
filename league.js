const league = document.querySelector("#league");
const leagueStart = document.querySelector("#league-start");
const leagueRound = document.querySelector("#league-round");
const leagueGroup = document.querySelector("#league-group");
const leagueStatus = document.querySelector("#league-status");
const leagueDetails = document.querySelector("#league-details");
const leagueQualified = document.querySelector("#league-qualified");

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
  const rankDifference = (ranks.get(match.away) ?? 25) - (ranks.get(match.home) ?? 25);
  const advantage = rankDifference * 0.035;
  match.score = [goals(1.45 + advantage), goals(1.45 - advantage)];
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
    (ranks.get(a.team) ?? 25) - (ranks.get(b.team) ?? 25)
  );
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
    return { letter, teams, rounds };
  });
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
    for (const match of group.rounds[roundsPlayed]) playMatch(match);
  }
  roundsPlayed++;
  renderLeague(true, false);
});

leagueGroup.addEventListener("change", () => renderLeague(true, false));
