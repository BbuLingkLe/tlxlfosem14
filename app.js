const letters = "ABCDEFGH";
const coachTeam = "서울 한빛고";
const rankedTeams = pots.slice(0, 3).flat();
let ranks = new Map(rankedTeams.map((team, index) => [team, index + 1]));
const firstSeasonRanks = new Map(ranks);
const allTeams = pots.flat();
const maxSeasons = 10;
const seasonResults = [];
let season = 1;
let seasonPots = pots;
let leagueMode = "draw";
const seasonLabel = document.querySelector("#season-label");
const seasonEnd = document.querySelector("#season-end");
const seasonAwards = document.querySelector("#season-awards");
const seasonEnding = document.querySelector("#season-ending");
const seasonNext = document.querySelector("#season-next");
const seasonWinners = document.querySelector("#season-winners");
const groups = document.querySelector("#groups");
const next = document.querySelector("#next");
const all = document.querySelector("#all");
const reset = document.querySelector("#reset");
const status = document.querySelector("#status");
const live = document.querySelector("#live");
const canon = document.querySelector("#canon");
const storyboard = document.querySelector("#storyboard");
const draws = [];
let groupView = "draw";

let activeScreen = "draw";
let selectedDrawGroup = 0;
let selectedDrawSeed = 0;
let selectedHistoryYear = 0;
let selectedRankingView = "players";
const groupAction = document.querySelector("#group-action");
const groupNext = document.querySelector("#group-next");
const groupAll = document.querySelector("#group-all");
const groupDrawActions = document.querySelector("#group-draw-actions");
const drawSeedOptions = document.querySelector("#draw-seed-options");
const drawPreviewTitle = document.querySelector("#draw-preview-title");
const drawPreviewTeams = document.querySelector("#draw-preview-teams");
const seasonYears = document.querySelector("#season-years");
const screens = [...document.querySelectorAll("[data-screen]")];
const navigation = [...document.querySelectorAll("[data-open-screen]")];
const rankingOptions = [...document.querySelectorAll("[data-ranking-view]")];

function renderScreens() {
  const started = leagueGroups.length > 0;
  const available = {
    draw: true,
    groups: true,
    league: started,
    knockout: started && roundsPlayed === pairings.length,
    rankings: started,
    history: seasonResults.length > 0
  };
  if (!available[activeScreen]) activeScreen = "draw";
  for (const screen of screens) screen.hidden = screen.dataset.screen !== activeScreen;
  for (const button of navigation) {
    const screen = button.dataset.openScreen;
    button.disabled = !available[screen];
    button.setAttribute("aria-pressed", String(screen === activeScreen));
  }
}

function showScreen(name) {
  activeScreen = name;
  renderScreens();
  const screen = screens.find(screen => screen.dataset.screen === activeScreen);
  window.scrollTo(0, 0);
  document.getElementById(screen.getAttribute("aria-labelledby") ?? "group-title").focus({ preventScroll: true });
}

for (const button of navigation) {
  button.addEventListener("click", () => showScreen(button.dataset.openScreen));
}
for (const button of rankingOptions) {
  button.addEventListener("click", () => {
    selectedRankingView = button.dataset.rankingView;
    renderRankingView();
  });
}

function renderRankingView() {
  for (const button of rankingOptions) {
    button.setAttribute("aria-pressed", String(button.dataset.rankingView === selectedRankingView));
  }
  document.querySelector("#player-rankings").hidden = selectedRankingView !== "players";
  tournamentRanking.hidden = selectedRankingView !== "teams";
}

const groupOptions = document.querySelector("#group-options");
const drawGroupButtons = [...letters].map((letter, index) => {
  const button = leagueElement("button", letter);
  button.type = "button";
  button.setAttribute("aria-controls", "groups");
  button.addEventListener("click", () => {
    selectedDrawGroup = index;
    renderDrawGroup();
  });
  groupOptions.append(button);
  return button;
});

function renderDrawGroup() {
  drawGroupButtons.forEach((button, index) => {
    button.setAttribute("aria-pressed", String(index === selectedDrawGroup));
    groups.children[index].hidden = index !== selectedDrawGroup;
  });
}

groupAction.addEventListener("click", () => openLeague(groupView));
leagueStart.addEventListener("click", () => openLeague("draw"));

function openLeague(mode) {
  if (leagueGroups.length && leagueMode === mode) {
    showScreen("league");
    return;
  }
  if (leagueGroups.length) {
    const confirmed = window.confirm("이 편성으로 시작하면 현재 연차의 경기 진행이 초기화돼요. 새 대회를 시작할까요?");
    if (!confirmed) return;
    if (seasonResults.length === season) seasonResults.pop();
    clearLeague();
  }
  startLeague(mode);
}

document.querySelector("#open-knockout").addEventListener("click", () => showScreen("knockout"));

function renderPagedTable(container, table) {
  const rows = [...table.tBodies[0].rows];
  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  let page = 0;
  if (pageCount < 2) {
    container.replaceChildren(table);
    return;
  }
  const controls = document.createElement("div");
  controls.className = "table-pager";
  const previous = leagueElement("button", "이전");
  const next = leagueElement("button", "다음");
  const label = leagueElement("span", "");
  label.setAttribute("aria-live", "polite");
  function update() {
    rows.forEach((row, index) => { row.hidden = Math.floor(index / pageSize) !== page; });
    previous.disabled = page === 0;
    next.disabled = page === pageCount - 1;
    label.textContent = `${page + 1} / ${pageCount}`;
  }
  previous.addEventListener("click", () => { page--; update(); });
  next.addEventListener("click", () => { page++; update(); });
  controls.append(previous, label, next);
  container.replaceChildren(table, controls);
  update();
}

function shuffled(teams) {
  const result = [...teams];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

const drawSeedButtons = pots.map((_, index) => {
  const button = leagueElement("button", `${index + 1}시드`);
  button.type = "button";
  button.setAttribute("aria-controls", "draw-preview-teams");
  button.addEventListener("click", () => {
    selectedDrawSeed = index;
    renderDrawPreview();
  });
  drawSeedOptions.append(button);
  return button;
});

function renderDrawPreview() {
  drawSeedButtons.forEach((button, index) => {
    button.setAttribute("aria-pressed", String(index === selectedDrawSeed));
    button.setAttribute("aria-label", `${index + 1}시드 ${draws[index] ? "추첨 결과" : "명단"}`);
  });
  const drawnTeams = draws[selectedDrawSeed];
  drawPreviewTitle.textContent = `${selectedDrawSeed + 1}시드 ${drawnTeams ? "추첨 결과" : "명단"}`;
  const teams = drawnTeams ?? seasonPots[selectedDrawSeed];
  drawPreviewTeams.replaceChildren(...teams.map((team, index) => {
    const item = document.createElement("li");
    const name = leagueElement("span", team, team === coachTeam ? "hanbit" : "");
    if (drawnTeams) {
      const button = leagueElement("button", "");
      button.type = "button";
      button.append(leagueElement("strong", `${letters[index]}조`), name);
      button.addEventListener("click", () => {
        groupView = "draw";
        selectedDrawGroup = index;
        render();
        showScreen("groups");
      });
      item.append(button);
    } else {
      const rank = ranks.has(team) ? `${ranks.get(team)}위` : "미랭크";
      item.append(name, leagueElement("span", rank, "slot-rank"));
    }
    return item;
  }));
}

function render() {
  const isComplete = draws.length === seasonPots.length;
  const started = leagueGroups.length > 0;
  const fixedGroups = groupView !== "draw";
  seasonLabel.textContent = `${season}년차 / ${maxSeasons}년`;
  canon.hidden = season !== 1;
  storyboard.hidden = season !== 1;

  const nextLabel = isComplete ? "추첨 완료" : `${draws.length + 1}시드 추첨 →`;
  next.textContent = nextLabel;
  groupNext.textContent = nextLabel;
  next.disabled = all.disabled = groupNext.disabled = groupAll.disabled = isComplete;
  groupDrawActions.hidden = fixedGroups || isComplete;
  const otherLeague = started && leagueMode !== "draw";
  reset.disabled = draws.length === 0 && (!started || otherLeague);
  reset.textContent = otherLeague ? "내 추첨 초기화" : "초기화";
  leagueStart.hidden = !isComplete;
  leagueStart.textContent = started && !otherLeague ? "조별리그 보기 →" : "조별리그 시작 →";
  renderDrawPreview();
  live.setAttribute("aria-pressed", String(groupView === "draw"));
  canon.setAttribute("aria-pressed", String(groupView === "canon"));
  storyboard.setAttribute("aria-pressed", String(groupView === "test"));
  groups.replaceChildren();

  const qualified = new Set(groupView === leagueMode ? roundOf16.flat() : []);
  let hanbitGroup;
  for (const [groupIndex, letter] of [...letters].entries()) {
    const teams = fixedGroups ? original[groupIndex] : seasonPots.map((_, potIndex) => draws[potIndex]?.[groupIndex]);
    const includesHanbit = teams.includes(coachTeam);
    if (includesHanbit) hanbitGroup = letter;
    const groupButton = drawGroupButtons[groupIndex];
    groupButton.classList.toggle("hanbit-group", includesHanbit);
    groupButton.setAttribute("aria-label", `${letter}조${includesHanbit ? " · 한빛고" : ""}`);
    const card = document.createElement("article");
    card.className = includesHanbit ? "group featured" : "group";
    const heading = document.createElement("h3");
    heading.innerHTML = `<strong>${letter}</strong> 조`;
    const list = document.createElement("ul");
    list.className = "slots";
    teams.forEach((team, index) => {
      const row = document.createElement("li");
      const seed = document.createElement("span");
      seed.className = "seed";
      seed.textContent = `S${index + 1}`;
      seed.setAttribute("aria-label", `${index + 1}시드`);
      const name = document.createElement("span");
      name.textContent = team ?? "미배정";
      name.className = team === coachTeam ? "hanbit" : team ? "" : "empty";
      const teamLabel = document.createElement("span");
      teamLabel.className = "slot-team";
      teamLabel.append(name);
      if (qualified.has(team)) {
        row.classList.add("qualified");
        const badge = document.createElement("span");
        badge.className = "qualification-badge";
        badge.textContent = "16강";
        badge.setAttribute("aria-label", "16강 진출");
        teamLabel.append(badge);
      }
      row.append(seed, teamLabel);
      if (team) {
        const rank = document.createElement("span");
        rank.className = "slot-rank";
        rank.title = "작년 전국 랭킹";
        rank.textContent = ranks.has(team) ? `${ranks.get(team)}위` : "미랭크";
        row.append(rank);
      }
      list.append(row);
    });
    card.append(heading, list);
    groups.append(card);
  }

  renderDrawGroup();
  const drawProgress = draws.length ? `배정 ${draws.length * 8}/32팀` : "추첨 대기 · 32팀";
  status.textContent = drawProgress;
  const groupProgress = groupView === "test" ? "test · 스토리보드" : fixedGroups ? "원작 조 편성" : drawProgress;
  document.querySelector("#group-progress").textContent = hanbitGroup ? `${groupProgress} · 한빛고 ${hanbitGroup}조` : groupProgress;
  renderLeague();
  groupAction.hidden = !fixedGroups && !isComplete;
  groupAction.textContent = started && leagueMode === groupView ? "조별리그 보기 →" : "조별리그 시작 →";
  renderRankingView();
  renderSeasonProgress();
}

function draw(count) {
  groupView = "draw";
  for (const pot of seasonPots.slice(draws.length, draws.length + count)) {
    draws.push(shuffled(pot));
  }
  selectedDrawSeed = draws.length - 1;
  render();
}
next.addEventListener("click", () => draw(1));
all.addEventListener("click", () => draw(seasonPots.length));
groupNext.addEventListener("click", () => draw(1));
groupAll.addEventListener("click", () => draw(seasonPots.length));

function clearLeague() {
  leagueGroups = [];
  roundsPlayed = 0;
  knockoutStages = [];
  roundOf16 = [];
  selectedKnockoutStage = 0;
  leagueQualified.open = false;
  selectedRankingView = "players";
  seasonEnd.querySelector("details").open = false;
  leagueMode = "draw";
}

function clearSeason() {
  clearLeague();
  draws.length = 0;
  selectedDrawSeed = 0;
  activeScreen = "draw";
  selectedDrawGroup = 0;
  groupView = "draw";
}

reset.addEventListener("click", () => {
  if (leagueGroups.length && leagueMode !== "draw") {
    draws.length = 0;
    selectedDrawSeed = 0;
  } else {
    if (seasonResults.length === season) seasonResults.pop();
    clearSeason();
  }
  render();
});

function renderSeasonProgress() {
  const result = seasonResults[season - 1];
  seasonEnd.hidden = !result;
  if (result && seasonAwards.dataset.season !== String(season)) {
    seasonAwards.replaceChildren(renderAwards(result.awards));
    seasonAwards.dataset.season = String(season);
  } else if (!result) {
    seasonAwards.replaceChildren();
    delete seasonAwards.dataset.season;
  }
  seasonNext.hidden = season === maxSeasons;
  seasonNext.textContent = `${season + 1}년차 시작 →`;
  seasonEnding.textContent = result
    ? `${season}년차 우승 · ${result.champion}${season === maxSeasons ? " · 10년 일정 완료" : ""}`
    : "";
  while (seasonWinners.children.length > seasonResults.length) {
    seasonWinners.lastElementChild.remove();
    seasonYears.lastElementChild.remove();
  }
  seasonResults.slice(seasonWinners.children.length).forEach(entry => {
    const index = seasonWinners.children.length;
    const item = document.createElement("li");
    item.append(renderSeasonArchive(entry, index));
    seasonWinners.append(item);
    const year = leagueElement("button", `${index + 1}년차`);
    year.type = "button";
    year.setAttribute("aria-controls", "season-winners");
    year.addEventListener("click", () => {
      selectedHistoryYear = index;
      renderSeasonYear();
    });
    seasonYears.append(year);
    selectedHistoryYear = index;
  });
  selectedHistoryYear = Math.max(0, Math.min(selectedHistoryYear, seasonResults.length - 1));
  renderSeasonYear();
  renderScreens();
}

function renderSeasonRanking(entry, index) {
  const previousRanks = index === 0 ? firstSeasonRanks : new Map(
    seasonResults[index - 1].ranking.map((team, position) => [team, position + 1])
  );
  const frame = document.createElement("div");
  frame.className = "season-ranking";
  const comparison = index === 0 ? "최초 순위" : "전년 최종";
  const table = createRankingTable(`${index + 1}년차 시즌말 랭킹`, ["최종", "학교", comparison, "변화"]);
  const body = table.createTBody();
  entry.ranking.forEach((team, position) => {
    const rank = position + 1;
    const previous = previousRanks.get(team);
    appendRankingRow(body, team, [`${rank}위`, team, previous ? `${previous}위` : "미랭크", rankingMovement(previous, rank)]);
  });
  renderPagedTable(frame, table);
  return frame;
}

function renderSeasonPlacements(entry) {
  const frame = document.createElement("div");
  frame.className = "season-ranking";
  const labels = new Map([[4, "우승"], [3, "준우승"], [2.5, "3위"], [2, "4강"], [1, "8강"], [0.5, "16강"], [0, "조별리그"]]);
  const records = new Map(entry.ranking.map(team => [team, [0, 0, 0]]));
  for (const { matches } of entry.matchRounds) {
    for (const { home, away, score } of matches) {
      const [homeGoals, awayGoals] = score;
      const homeOutcome = homeGoals > awayGoals ? 0 : homeGoals < awayGoals ? 2 : 1;
      records.get(home)[homeOutcome]++;
      records.get(away)[2 - homeOutcome]++;
    }
  }
  const table = createRankingTable("대회 최종 순위", ["순위", "학교", "대회 성적", "승·무·패"]);
  const body = table.createTBody();
  const teams = [...entry.ranking].sort((a, b) => entry.finishes.get(b) - entry.finishes.get(a));
  let place = 1;
  teams.forEach((team, index) => {
    const finish = entry.finishes.get(team);
    if (index > 0 && finish !== entry.finishes.get(teams[index - 1])) place = index + 1;
    const unresolved = entry.mode === "test" && finish === 2;
    const outcome = finish === 2 && !unresolved ? "3·4위전 패" : labels.get(finish);
    appendRankingRow(body, team, [unresolved ? "—" : `${place}위`, team, outcome, records.get(team).join("–")]);
  });
  renderPagedTable(frame, table);
  const note = entry.mode === "test"
    ? "원작 결승과 3·4위전에 같은 팀이 기록되어 4위는 미확정으로 표시해요. 승·무·패는 경기 스코어 기준이에요."
    : "같은 단계에서 탈락한 팀은 공동 순위예요. 승·무·패는 경기 스코어 기준이에요.";
  frame.append(leagueElement("p", note, "league-rules"));
  return frame;
}

function renderSeasonArchive(entry, index) {
  const archive = document.createElement("section");
  const title = leagueElement("h3", `${index + 1}년차${entry.mode === "test" ? " · test" : ""} · 우승 ${entry.champion}`);
  const placement = leagueElement("p", `준우승 · ${entry.runnerUp} / 3위 · ${entry.third}`, "season-runner-up");
  const options = document.createElement("div");
  options.className = "touch-options archive-options";
  options.setAttribute("role", "group");
  options.setAttribute("aria-label", "시즌 기록 보기");
  const views = [
    ["시즌말 랭킹", () => renderSeasonRanking(entry, index)],
    ["대회 순위", () => renderSeasonPlacements(entry)],
    ["경기 기록", () => renderSeasonMatches(entry.matchRounds)],
    ["선수 기록", () => renderSeasonPlayers(entry.players, entry.ranking)],
    ["개인상", () => renderAwards(entry.awards)]
  ].map(([label, build], viewIndex) => {
    const button = leagueElement("button", label);
    button.type = "button";
    const panel = document.createElement("div");
    panel.id = `season-${index + 1}-view-${viewIndex + 1}`;
    button.setAttribute("aria-controls", panel.id);
    options.append(button);
    return { button, panel, build };
  });
  function select(active) {
    for (const view of views) {
      const selected = view === active;
      view.button.setAttribute("aria-pressed", String(selected));
      view.panel.hidden = !selected;
      if (selected && !view.panel.firstChild) view.panel.append(view.build());
    }
  }
  for (const view of views) view.button.addEventListener("click", () => select(view));
  archive.append(title, placement, options, ...views.map(view => view.panel));
  select(views[0]);
  return archive;
}

function renderSeasonYear() {
  [...seasonYears.children].forEach((button, index) => {
    button.setAttribute("aria-pressed", String(index === selectedHistoryYear));
    seasonWinners.children[index].hidden = index !== selectedHistoryYear;
  });
}

seasonNext.addEventListener("click", () => {
  const result = seasonResults[season - 1];
  if (!result || season >= maxSeasons) return;
  ranks = new Map(result.ranking.map((team, index) => [team, index + 1]));
  seasonPots = Array.from({ length: 4 }, (_, index) => result.ranking.slice(index * 8, index * 8 + 8));
  season++;
  clearSeason();
  renderRoster();
  render();
  showScreen("draw");
});

live.addEventListener("click", () => {
  groupView = "draw";
  render();
});
canon.addEventListener("click", () => {
  groupView = "canon";
  selectedDrawGroup = original.findIndex(teams => teams.includes(coachTeam));
  render();
});

storyboard.addEventListener("click", () => {
  groupView = "test";
  selectedDrawGroup = original.findIndex(teams => teams.includes(coachTeam));
  render();
});

const roster = document.querySelector("#pots");
const labels = ["작년 1–8위", "작년 9–16위", "작년 17–24위", "추가 시드"];
function renderRoster() {
  roster.replaceChildren();
  const ranges = season === 1 ? labels : [...labels.slice(0, 3), "작년 25–32위"];
  seasonPots.forEach((teams, index) => {
    const details = document.createElement("details");
    details.open = index === 0;
    const heading = document.createElement("summary");
    heading.innerHTML = `${index + 1}시드 <span>${ranges[index]}</span>`;
    const list = document.createElement("ul");
    list.className = "roster";
    teams.forEach(team => {
      const row = document.createElement("li");
      if (ranks.has(team)) {
        const rank = document.createElement("span");
        rank.className = "rank";
        rank.textContent = String(ranks.get(team));
        row.append(rank);
      }
      if (team === coachTeam) row.className = "hanbit";
      row.append(team);
      list.append(row);
    });
    details.append(heading, list);
    roster.append(details);
  });
}
renderRoster();
render();
