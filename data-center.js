const matchupMinimumGames = 5;

function seasonMatchRounds(year, includeUpcoming = false) {
  const archive = progress.seasonResults[year - 1]?.matchRounds;
  if (archive) return archive;
  if (year !== progress.season) return [];
  const conference = progress.conferenceLeague;
  const regularMatchdays = conference?.matchdays.length;
  if (!includeUpcoming) return labelMatchRounds(playedMatchRounds(), regularMatchdays);

  if (conference) {
    const rounds = [...conference.matchdays, ...conference.playoffRounds];
    const next = nextConferencePlayoffPairs(conference);
    if (next.length) rounds.push(next);
    return labelMatchRounds(rounds, regularMatchdays);
  }

  if (!progress.leagueGroups.length) return [];
  const groupRounds = pairings.map((_, index) => progress.leagueGroups.flatMap(group => group.rounds[index]));
  const rounds = [...groupRounds, ...playedMatchRounds().slice(pairings.length)];
  const stage = progress.knockoutStages.length;
  if (progress.roundsPlayed === pairings.length && stage < stageNames.length) {
    if (stage === 2 && progress.leagueMode === "test") {
      rounds.push(storyboardSemifinalLegs.flatMap((leg, index) => leg.map(([home, away]) => ({
        home, away, archiveLabel: `4강 ${index + 1}차전`
      }))));
    } else {
      const next = nextKnockoutPairs(stage).map(([home, away]) => ({ home, away, archiveLabel: stageNames[stage] }));
      if (stage === 3) {
        const [home, away] = thirdPlacePair();
        next.unshift({ home, away, archiveLabel: "3·4위전" });
      }
      rounds.push(next);
    }
  }
  return labelMatchRounds(rounds);
}

function fixturesForTeam(team, year, rounds) {
  return rounds.flatMap(({ label, matches }) => matches.filter(({ home, away }) => home === team || away === team)
    .map(match => {
      const opponent = match.home === team ? match.away : match.home;
      const stage = !match.archiveLabel || progress.conferenceLeague ? label
        : label.startsWith("조별") ? `${label} · ${match.archiveLabel}` : match.archiveLabel;
      return { year, stage, opponent, match };
    }));
}

function collectHeadToHead(team, season) {
  const opponents = new Map();
  for (let year = 1; year <= progress.season; year++) {
    if (season && year !== Number(season)) continue;
    for (const fixture of fixturesForTeam(team, year, seasonMatchRounds(year))) {
      if (!fixture.match.score) continue;
      if (!opponents.has(fixture.opponent)) opponents.set(fixture.opponent, []);
      opponents.get(fixture.opponent).push(fixture);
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

function matchupLabel({ played, wins, losses }) {
  if (played < matchupMinimumGames) return "표본 부족";
  const decided = wins + losses;
  const winShare = decided ? wins / decided : 0.5;
  if (winShare > 0.55) return "우세";
  if (winShare < 0.45) return "열세";
  return "대등";
}

function renderDataCenter() {
  const team = document.querySelector("#data-center-team");
  const opponentSelect = document.querySelector("#data-center-opponent");
  const season = document.querySelector("#data-center-season");
  const result = document.querySelector("#data-center-result");
  const filters = progress.dataCenter ??= { team: coachTeam, opponent: "", season: "" };
  const viewButtons = [...document.querySelectorAll("[data-center-view]")];
  filters.view ??= "headToHead";
  const schools = [...allTeams].sort((a, b) => a.localeCompare(b, "ko"));
  const option = (label, value = label) => {
    const element = leagueElement("option", label);
    element.value = value;
    return element;
  };
  team.replaceChildren(...schools.map(school => option(school)));
  team.value = filters.team;
  function updateViewControls() {
    const schedule = filters.view === "schedule";
    opponentSelect.closest("label").hidden = schedule;
    const years = Array.from({ length: progress.season }, (_, index) => {
      const year = progress.season - index;
      return option(`${year}년차${index === 0 ? " · 현재" : ""}`, year);
    });
    season.replaceChildren(...(schedule ? years : [option("전체 시즌", ""), ...years]));
    season.value = schedule ? filters.scheduleSeason ?? progress.season : filters.season;
    for (const button of viewButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.centerView === filters.view));
    }
  }

  function updateOpponents() {
    if (filters.opponent === filters.team) filters.opponent = "";
    opponentSelect.replaceChildren(option("전체 상대", ""), ...schools.filter(school => school !== filters.team).map(school => option(school)));
    opponentSelect.value = filters.opponent;
  }

  let meetings;
  function update() {
    if (filters.view === "schedule") {
      renderTeamSchedule(result, filters.team, Number(season.value));
      return;
    }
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
      `승·무·패는 스코어 기준이에요. 상성은 맞대결 ${matchupMinimumGames}경기부터 판정해요. 승패가 난 경기 중 승리 비율이 45~55%면 대등, 그보다 높으면 우세, 낮으면 열세예요. 모두 무승부면 대등이에요.`,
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
    if (filters.view === "schedule") filters.scheduleSeason = season.value;
    else filters.season = season.value;
    update();
  };
  for (const button of viewButtons) {
    button.onclick = () => {
      filters.view = button.dataset.centerView;
      updateViewControls();
      update();
    };
  }
  updateViewControls();
  updateOpponents();
  update();
}

function buildOpponentTable(team, meetings, selectOpponent) {
  const table = createRankingTable("학교별 상대전적", ["상대 학교", "경기", "승·무·패", "상성"]);
  table.className = "data-center-table data-center-opponents";
  const body = table.createTBody();
  for (const [school, fixtures] of meetings) {
    const record = headToHeadRecord(team, fixtures);
    const { played, wins, draws, losses } = record;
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
  const table = createRankingTable("일정 순서로 보는 맞대결", ["시즌·경기", "스코어", "결과"]);
  table.className = "data-center-table data-center-matches";
  const body = table.createTBody();
  for (const { year, stage, match } of fixtures) {
    const outcome = matchOutcome(match, team);
    const label = leagueElement("th", `${year}년차 · ${stage}`);
    label.scope = "row";
    if (outcome === "무" && match.winner) {
      const decision = match.decision ?? "승부차기 승리";
      label.append(leagueElement("small", `${match.winner} ${decision}`));
    }
    const status = document.createElement("td");
    status.append(matchResultBadge(outcome));
    body.insertRow().append(label, leagueElement("td", scoreForSchool(match, team)), status);
  }
  return table;
}

function scoreForSchool({ home, score }, team) {
  if (!score) return "–";
  return home === team ? score.join(" : ") : `${score[1]} : ${score[0]}`;
}

function renderTeamSchedule(result, team, year) {
  const fixtures = fixturesForTeam(team, year, seasonMatchRounds(year, true));
  result.replaceChildren(leagueElement("h3", `${team} · ${year}년차 경기 일정`));
  if (!fixtures.length) {
    result.append(leagueElement("p", "이 시즌의 확정된 경기 일정이 없어요.", "league-rules"));
    return;
  }

  const table = createRankingTable("시즌 경기 일정", ["라운드·상대", "스코어", "결과"]);
  table.className = "data-center-table data-center-matches";
  const body = table.createTBody();
  const past = fixtures.some(({ match }) => !match.score) ? collectHeadToHead(team, "") : new Map();
  for (const { opponent, stage, match } of fixtures) {
    const label = leagueElement("th", opponent);
    label.scope = "row";
    label.append(leagueElement("small", stage));
    const outcome = matchOutcome(match, team);
    if (outcome === "무" && match.winner) {
      label.append(leagueElement("small", `${match.winner} ${match.decision ?? "승부차기 승리"}`));
    }
    const previous = match.score ? undefined : past.get(opponent)?.at(-1);
    if (previous) {
      const previousLine = leagueElement("small", `직전 맞대결 ${scoreForSchool(previous.match, team)} `, "previous-match");
      previousLine.append(matchResultBadge(matchOutcome(previous.match, team)));
      label.append(previousLine);
    }
    const status = document.createElement("td");
    status.append(matchResultBadge(outcome));
    body.insertRow().append(label, leagueElement("td", scoreForSchool(match, team)), status);
  }
  const list = document.createElement("div");
  result.append(list);
  renderPagedTable(list, table);
}
