const conferenceViewPreferences = new WeakMap();

function conferenceViewState(state) {
  let view = conferenceViewPreferences.get(state);
  if (!view) {
    view = {
      conference: state.conferences.findIndex(({ teams }) => teams.includes(coachTeam)),
      section: "standings",
      matchday: 0,
      viewedMatchdayCount: null,
      playoffRound: 0,
      viewedPlayoffCount: null
    };
    conferenceViewPreferences.set(state, view);
  }
  return view;
}

function buildConferenceStandingsTable(name, records, form, complete = true) {
  const table = leagueElement("table", "", "conference-standings-table");
  const caption = table.createCaption();
  caption.textContent = `${name} 콘퍼런스 순위표`;
  const started = records.some(({ played }) => played > 0);
  const key = leagueElement("span", "", "conference-standings-key");
  if (started) {
    key.append(
      leagueElement("span", complete ? "1–2위 준결승 직행" : "1–2위 준결승 직행권", "conference-key-bye"),
      leagueElement("span", complete ? "3–6위 플레이오프 진출" : "3–6위 플레이오프권")
    );
  } else {
    key.textContent = "첫 라운드가 끝나면 순위가 표시돼요.";
  }
  caption.append(key);
  const head = table.createTHead().insertRow();
  for (const title of ["순위", "학교", "경기", "승·무·패", "득실", "승점"]) {
    const cell = leagueElement("th", title);
    cell.scope = "col";
    head.append(cell);
  }
  addTeamFormHeading(table);
  const body = table.createTBody();
  records.forEach(({ team, played, wins, draws, losses, difference, points }, index) => {
    const row = body.insertRow();
    if (started && index < 2) row.classList.add("conference-bye");
    else if (started && index < 6) row.classList.add("conference-qualified");
    const school = leagueElement("th", team, team === coachTeam ? "hanbit" : "");
    school.scope = "row";
    appendTeamForm(school, form.get(team));
    const rank = leagueElement("td", "");
    rank.append(leagueElement("span", started ? index + 1 : "–", "conference-rank"));
    row.append(
      rank, school, leagueElement("td", played),
      leagueElement("td", [wins, draws, losses].join("·")),
      leagueElement("td", difference > 0 ? `+${difference}` : difference), leagueElement("td", points)
    );
  });
  return table;
}

function conferenceMatchList(matches, contextForTeam = () => "") {
  const list = leagueElement("ul", "", "conference-match-list");
  for (const match of matches) {
    const item = document.createElement("li");
    const makeSchool = (team, isHome) => {
      const school = leagueElement("span", team, match.winner === team || team === coachTeam ? "hanbit" : "");
      const context = contextForTeam(team, isHome);
      if (context) school.append(leagueElement("small", context));
      return school;
    };
    if (match.decision) item.append(leagueElement("small", `${match.winner} ${match.decision}`, "match-label"));
    item.append(
      makeSchool(match.home, true),
      leagueElement("strong", match.score ? match.score.join(" : ") : "예정"),
      makeSchool(match.away, false)
    );
    if (match.playerStats) item.append(matchPlayerDetails(match));
    list.append(item);
  }
  return list;
}

function renderConferenceSeason() {
  const state = progress.conferenceLeague;
  const view = conferenceViewState(state);
  const played = state.playedMatchdays;
  const complete = played === state.matchdays.length;
  if (view.viewedMatchdayCount !== played) {
    view.matchday = Math.max(0, played - 1);
    view.viewedMatchdayCount = played;
  }
  document.querySelector("#conference-regular-status").textContent =
    `${progress.season}년차 · ${played}/${state.matchdays.length}라운드 완료`;
  const next = document.querySelector("#conference-next-matchday");
  next.hidden = complete;
  next.textContent = `${played + 1}라운드 진행`;
  document.querySelector("#conference-open-playoffs").hidden = !complete;
  const market = state.midseasonTransfers?.at(-1);
  const openMarket = document.querySelector("#conference-midseason-transfers");
  openMarket.hidden = market?.round !== played;
  if (!openMarket.hidden) openMarket.textContent = `${played}라운드 이적 현황 · ${market.transfers.length}명`;

  for (const button of document.querySelectorAll("#conference-selector button")) {
    const conference = Number(button.dataset.conferenceIndex);
    button.setAttribute("aria-pressed", String(conference === view.conference));
    button.onclick = () => {
      view.conference = conference;
      renderConferenceSeason();
    };
  }
  for (const button of document.querySelectorAll("#conference-regular-views button")) {
    const section = button.dataset.conferenceView;
    button.setAttribute("aria-pressed", String(section === view.section));
    button.onclick = () => {
      view.section = section;
      renderConferenceSeason();
    };
  }
  const standings = document.querySelector("#conference-standings");
  const schedule = document.querySelector("#conference-schedule");
  const showingStandings = view.section === "standings";
  standings.hidden = !showingStandings;
  schedule.hidden = showingStandings;
  const { name, teams } = state.conferences[view.conference];
  if (showingStandings) {
    standings.replaceChildren(
      buildConferenceStandingsTable(name, conferenceStandings(state, view.conference),
        collectRecentForm(state.matchdays.slice(0, played)), complete),
      leagueElement("p", "승리 3점 · 무승부 1점. 승점이 같으면 골득실, 다득점, 다승, 학교 이름 순으로 정해요.", "league-rules")
    );
    return;
  }

  const selector = document.querySelector("#conference-matchday");
  selector.replaceChildren(...state.matchdays.map((_, index) => {
    const label = `${index + 1}라운드 · ${index < played ? "완료" : "예정"}`;
    const option = leagueElement("option", label);
    option.value = String(index);
    return option;
  }));
  selector.value = String(view.matchday);

  function showFixtures() {
    const allMatches = state.matchdays[view.matchday];
    const matches = allMatches.filter(({ home, away }) => teams.includes(home) || teams.includes(away));
    const crossed = matches[0].conference === null;
    const fixtures = leagueElement("section", "", "league-schedule");
    const heading = crossed ? "동·서부 교류전" : `${name} 콘퍼런스 경기`;
    const context = (team, isHome) => {
      const venue = isHome ? "홈" : "원정";
      return crossed ? `${state.conferences.find(({ teams: members }) => members.includes(team)).name} · ${venue}` : venue;
    };
    fixtures.append(leagueElement("h3", heading), conferenceMatchList(matches, context));
    document.querySelector("#conference-fixtures").replaceChildren(fixtures);
  }
  selector.onchange = () => {
    view.matchday = Number(selector.value);
    showFixtures();
  };
  showFixtures();
}

function renderConferencePlayoffs() {
  const state = progress.conferenceLeague;
  const view = conferenceViewState(state);
  const played = state.playoffRounds.length;
  const complete = played === conferencePlayoffLabels.length;
  if (view.viewedPlayoffCount !== played) {
    view.playoffRound = Math.max(0, played - 1);
    view.viewedPlayoffCount = played;
  }

  const next = document.querySelector("#conference-next-playoff");
  const seasonEnd = document.querySelector("#conference-season-end");
  const rounds = document.querySelector("#conference-playoff-rounds");
  const fixtures = document.querySelector("#conference-playoff-matches");
  const status = document.querySelector("#conference-playoff-status");
  const result = progress.seasonResults[progress.season - 1];
  const openTransfers = document.querySelector("#conference-open-transfers");
  const nextSeason = document.querySelector("#conference-next-season");
  const hasTransfers = complete && Array.isArray(result?.transfers);
  next.hidden = complete || !state.playoffSeeds;
  seasonEnd.hidden = !complete;
  openTransfers.hidden = !hasTransfers;
  nextSeason.hidden = !complete || hasTransfers;
  if (!state.playoffSeeds) {
    status.textContent = "정규리그가 끝나면 대진이 정해져요.";
    rounds.replaceChildren();
    fixtures.replaceChildren();
    return;
  }
  if (complete) {
    status.textContent = `${progress.season}년차 우승 · ${result.champion}`;
    nextSeason.textContent = `${progress.season + 1}년차 시작 →`;
    document.querySelector("#conference-award-results").replaceChildren(renderAwards(result.awards));
  } else {
    status.textContent = `${progress.season}년차 · ${conferencePlayoffLabels[played]} 대진 확정`;
    next.textContent = `${conferencePlayoffLabels[played]} 진행`;
  }

  const shortLabels = ["1라운드", "준결승", "콘퍼런스 결승", "리그 결승"];
  rounds.replaceChildren(...conferencePlayoffLabels.map((label, index) => {
    const button = leagueElement("button", shortLabels[index]);
    button.type = "button";
    button.dataset.playoffIndex = String(index);
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-controls", "conference-playoff-matches");
    button.setAttribute("aria-pressed", String(index === view.playoffRound));
    button.disabled = index > played;
    button.addEventListener("click", () => {
      view.playoffRound = index;
      renderConferencePlayoffs();
      rounds.children[index].focus({ preventScroll: true });
    });
    return button;
  }));

  const matches = state.playoffRounds[view.playoffRound] ?? nextConferencePlayoffPairs(state);
  const finalRound = view.playoffRound === conferencePlayoffLabels.length - 1;
  const crossRound = view.playoffRound === 2 && matches.every(({ conference }) => conference === null);
  const context = team => {
    const conference = state.playoffSeeds.findIndex(seeds => seeds.includes(team));
    const seed = state.playoffSeeds[conference].indexOf(team) + 1;
    return `${state.conferences[conference].name} ${seed}위`;
  };
  let groups;
  if (finalRound) {
    groups = [{ title: "리그 결승", games: matches }];
  } else if (crossRound) {
    groups = matches.map((match, index) => ({
      title: `${conferenceNames[index]} 상위 vs ${conferenceNames[1 - index]} 하위`,
      games: [match]
    }));
  } else {
    groups = state.conferences.map(({ name }, index) => ({
      title: `${name} 콘퍼런스`,
      games: matches.filter(match => match.conference === index)
    }));
  }
  fixtures.replaceChildren(...groups.map(({ title, games }, index) => {
    const section = leagueElement("section", "", "league-schedule conference-playoff-group");
    section.append(leagueElement("h3", title));
    if (view.playoffRound === 0) {
      const [first, second] = state.playoffSeeds[index];
      section.append(leagueElement("p", `준결승 직행 · 1위 ${first}, 2위 ${second}`, "league-rules"));
    }
    section.append(conferenceMatchList(games, context));
    return section;
  }));
}
