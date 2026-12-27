function collectHeadToHead(team, season) {
  const opponents = new Map();
  for (let year = 1; year <= progress.season; year++) {
    if (season && year !== Number(season)) continue;
    const archived = progress.seasonResults[year - 1];
    const rounds = archived?.matchRounds ?? (year === progress.season
      ? labelMatchRounds(playedMatchRounds(), progress.conferenceLeague?.matchdays.length)
      : []);
    for (const { label, matches } of rounds) {
      for (const match of matches) {
        if (!match.score || (match.home !== team && match.away !== team)) continue;
        const opponent = match.home === team ? match.away : match.home;
        if (!opponents.has(opponent)) opponents.set(opponent, []);
        const stage = !match.archiveLabel || progress.conferenceLeague ? label
          : label.startsWith("조별") ? `${label} · ${match.archiveLabel}` : match.archiveLabel;
        opponents.get(opponent).push({ year, stage, match });
      }
    }
  }
  return opponents;
}

function headToHeadRecord(team, fixtures) {
  return collectTeamRecords({
    ranking: [team],
    matchRounds: [{ matches: fixtures.map(({ match }) => match) }]
  }).get(team);
}

function matchupLabel({ played, wins, losses, difference }) {
  if (played < 3) return "표본 부족";
  if (wins > losses && difference > 0) return "우세";
  if (wins < losses && difference < 0) return "열세";
  return "백중세";
}

function renderDataCenter() {
  const team = document.querySelector("#data-center-team");
  const opponentSelect = document.querySelector("#data-center-opponent");
  const season = document.querySelector("#data-center-season");
  const result = document.querySelector("#data-center-result");
  const filters = progress.dataCenter ??= { team: coachTeam, opponent: "", season: "" };
  const schools = [...allTeams].sort((a, b) => a.localeCompare(b, "ko"));
  const option = (label, value = label) => {
    const element = leagueElement("option", label);
    element.value = value;
    return element;
  };
  team.replaceChildren(...schools.map(school => option(school)));
  team.value = filters.team;
  season.replaceChildren(option("전체 시즌", ""), ...Array.from({ length: progress.season }, (_, index) => {
    const year = progress.season - index;
    return option(`${year}년차${index === 0 ? " · 현재" : ""}`, year);
  }));
  season.value = filters.season;

  function updateOpponents() {
    if (filters.opponent === filters.team) filters.opponent = "";
    opponentSelect.replaceChildren(option("전체 상대", ""), ...schools.filter(school => school !== filters.team).map(school => option(school)));
    opponentSelect.value = filters.opponent;
  }

  let meetings;
  function update() {
    meetings = collectHeadToHead(filters.team, filters.season);
    showResults();
  }

  function showResults(focusHeading = false) {
    const { team, opponent } = filters;
    const fixtures = opponent ? meetings.get(opponent) ?? [] : [...meetings.values()].flat();
    const record = headToHeadRecord(team, fixtures);
    const heading = leagueElement("h3", opponent ? `${team} vs ${opponent}` : `${team} 상대전적`);
    heading.tabIndex = -1;
    result.replaceChildren(heading);
    if (focusHeading) heading.focus();
    if (!record.played) {
      result.append(leagueElement("p", "선택한 기간에 맞대결 기록이 없어요.", "league-rules"));
      return;
    }

    const { played, wins, draws, losses, scored, conceded, difference } = record;
    const stats = leagueElement("dl", "", "data-center-stats");
    for (const [label, value] of [
      ["경기", `${played}경기`], ["승·무·패", `${wins}·${draws}·${losses}`],
      ["득점·실점", `${scored}·${conceded}`], ["골득실", difference > 0 ? `+${difference}` : difference]
    ]) {
      const metric = document.createElement("div");
      metric.append(leagueElement("dt", label), leagueElement("dd", value));
      stats.append(metric);
    }
    result.append(stats);
    if (opponent) {
      const matchup = matchupLabel(record);
      const status = leagueElement("p", `상성 · ${matchup}`, "data-center-matchup");
      status.dataset.matchup = matchup;
      result.append(status);
    }
    result.append(leagueElement("p",
      "상대전적은 스코어 기준이에요. 3경기 이상 치른 상대에게 승리가 패배보다 많고 골득실이 양수면 우세, 둘 다 반대면 열세로 표시해요.",
      "league-rules"
    ));
    const list = document.createElement("div");
    result.append(list);
    const table = opponent ? buildHeadToHeadMatches(team, fixtures) : buildOpponentTable(team, meetings, school => {
      filters.opponent = school;
      opponentSelect.value = school;
      showResults(true);
    });
    renderPagedTable(list, table);
  }

  team.onchange = () => {
    filters.team = team.value;
    updateOpponents();
    update();
  };
  opponentSelect.onchange = () => {
    filters.opponent = opponentSelect.value;
    showResults();
  };
  season.onchange = () => {
    filters.season = season.value;
    update();
  };
  updateOpponents();
  update();
}

function buildOpponentTable(team, meetings, selectOpponent) {
  const table = createRankingTable("학교별 상대전적", ["상대 학교", "경기", "승·무·패", "상성"]);
  table.className = "data-center-table data-center-opponents";
  const body = table.createTBody();
  const records = [...meetings].map(([school, fixtures]) => ({ school, ...headToHeadRecord(team, fixtures) }));
  records.sort((a, b) => b.played - a.played || a.school.localeCompare(b.school, "ko"));
  for (const record of records) {
    const { school, played, wins, draws, losses } = record;
    const row = body.insertRow();
    const cell = document.createElement("th");
    cell.scope = "row";
    const button = leagueElement("button", school);
    button.type = "button";
    button.addEventListener("click", () => selectOpponent(school));
    cell.append(button);
    const matchup = matchupLabel(record);
    const status = leagueElement("td", matchup);
    status.dataset.matchup = matchup;
    row.append(cell, leagueElement("td", played), leagueElement("td", `${wins}·${draws}·${losses}`), status);
  }
  return table;
}

function buildHeadToHeadMatches(team, fixtures) {
  const table = createRankingTable("최근 맞대결부터", ["시즌·경기", "스코어", "결과"]);
  table.className = "data-center-table data-center-matches";
  const body = table.createTBody();
  for (const { year, stage, match } of [...fixtures].reverse()) {
    const [scored, conceded] = team === match.home ? match.score : [...match.score].reverse();
    const outcome = scored > conceded ? "승" : scored < conceded ? "패" : "무";
    const label = leagueElement("th", `${year}년차 · ${stage}`);
    label.scope = "row";
    if (outcome === "무" && match.winner) {
      const decision = match.decision ?? "승부차기 승리";
      label.append(leagueElement("small", `${match.winner} ${decision}`));
    }
    body.insertRow().append(label, leagueElement("td", `${scored} : ${conceded}`), leagueElement("td", outcome));
  }
  return table;
}
