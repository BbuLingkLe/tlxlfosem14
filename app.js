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
const seasonHistory = document.querySelector("#season-history");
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

const navigation = [...document.querySelectorAll(".section-nav a")].map(link => {
  const target = document.querySelector(link.hash);
  link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (target.parentElement === seasonHistory) seasonHistory.open = true;
    target.scrollIntoView({ block: "start" });
    target.focus({ preventScroll: true });
  });
  return { link, target };
});

function shuffled(teams) {
  const result = [...teams];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function render() {
  const isComplete = draws.length === seasonPots.length;
  const started = leagueGroups.length > 0;
  const fixedGroups = groupView !== "draw";
  seasonLabel.textContent = `${season}년차 / ${maxSeasons}년`;
  canon.hidden = season !== 1;
  storyboard.hidden = season !== 1;
  next.innerHTML = isComplete ? "추첨 완료" : `${draws.length + 1}시드 추첨 <span aria-hidden="true">→</span>`;
  next.disabled = isComplete || started || fixedGroups;
  all.disabled = isComplete || started || fixedGroups;
  reset.disabled = draws.length === 0 && !fixedGroups && !started;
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

  const progress = groupView === "test" ? "test · 스토리보드" : fixedGroups ? "원작 조 편성" : draws.length ? `배정 ${draws.length * 8}/32팀` : "추첨 대기 · 32팀";
  status.textContent = hanbitGroup ? `${progress} · 한빛고 ${hanbitGroup}조` : progress;
  renderLeague();
  renderSeasonProgress();
}

function draw(count) {
  groupView = "draw";
  for (const pot of seasonPots.slice(draws.length, draws.length + count)) {
    draws.push(shuffled(pot));
  }
  render();
}
next.addEventListener("click", () => draw(1));
all.addEventListener("click", () => draw(seasonPots.length));
function clearSeason() {
  draws.length = 0;
  leagueGroups = [];
  roundsPlayed = 0;
  knockoutStages = [];
  roundOf16 = [];
  selectedKnockoutStage = 0;
  tournamentRanking.open = false;
  groupView = "draw";
  leagueMode = "draw";
}

reset.addEventListener("click", () => {
  if (seasonResults.length === season) seasonResults.pop();
  clearSeason();
  render();
});

function renderSeasonProgress() {
  const result = seasonResults[season - 1];
  seasonEnd.hidden = !result || league.hidden;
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
  seasonHistory.hidden = seasonResults.length === 0;
  for (const { link, target } of navigation) {
    link.hidden = Boolean(target.closest("[hidden]"));
  }
  while (seasonWinners.children.length > seasonResults.length) {
    seasonWinners.lastElementChild.remove();
  }
  seasonResults.slice(seasonWinners.children.length).forEach(entry => {
    const index = seasonWinners.children.length;
    const previousRanks = index === 0 ? firstSeasonRanks : new Map(
      seasonResults[index - 1].ranking.map((team, position) => [team, position + 1])
    );
    const details = document.createElement("details");
    const summary = leagueElement("summary", `${index + 1}년차${entry.mode === "test" ? " · test" : ""} · 우승 ${entry.champion}`);
    const runnerUp = leagueElement("p", `준우승 · ${entry.runnerUp}`, "season-runner-up");
    const frame = document.createElement("div");
    frame.className = "ranking-scroll";
    const comparison = index === 0 ? "최초 순위" : "전년 최종";
    const table = createRankingTable(`${index + 1}년차 시즌말 랭킹`, ["최종", "학교", comparison, "변화"]);
    const body = table.createTBody();
    entry.ranking.forEach((team, position) => {
      const rank = position + 1;
      const previous = previousRanks.get(team);
      appendRankingRow(body, team, [`${rank}위`, team, previous ? `${previous}위` : "미랭크", rankingMovement(previous, rank)]);
    });
    frame.append(table);
    const awards = document.createElement("details");
    awards.append(leagueElement("summary", "개인상과 베스트 11"), renderAwards(entry.awards));
    details.append(summary, runnerUp, frame, awards);
    const item = document.createElement("li");
    item.append(details);
    seasonWinners.append(item);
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
  next.focus();
});

live.addEventListener("click", () => {
  groupView = "draw";
  render();
});
canon.addEventListener("click", () => {
  groupView = "canon";
  render();
});

storyboard.addEventListener("click", () => {
  groupView = "test";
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
