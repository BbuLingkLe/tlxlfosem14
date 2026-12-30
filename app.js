const letters = "ABCDEFGH";
const coachTeam = "서울 한빛고";
const firstSeasonRanks = new Map(pots.slice(0, 3).flat().map((team, index) => [team, index + 1]));
const allTeams = pots.flat();
const gameModeLabels = { normal: "일반 모드", transfer: "이적 모드", league: "리그 모드" };
const autoSaveInterval = 5;
let gameMode = null;
let progress = null;
let activeGameSlot = null;

function createGameProgress() {
  return {
    season: 1,
    saveRoundCount: 0,
    ranks: new Map(firstSeasonRanks),
    seasonPots: pots,
    seasonResults: [],
    draws: [],
    groupView: "draw",
    leagueMode: "draw",
    leagueGroups: [],
    roundsPlayed: 0,
    roundOf16: [],
    knockoutStages: [],
    activeScreen: "groups",
    selectedDrawGroup: 0,
    selectedDrawSeed: 0,
    selectedLeagueGroup: 0,
    selectedLeagueRound: 0,
    selectedKnockoutStage: 0,
    selectedHistoryYear: 0,
    selectedRankingView: "players",
    squadTeam: coachTeam
  };
}

const seasonLabel = document.querySelector("#season-label");
const seasonEnd = document.querySelector("#season-end");
const seasonAwards = document.querySelector("#season-awards");
const seasonEnding = document.querySelector("#season-ending");
const seasonNext = document.querySelector("#season-next");
const seasonEndActions = document.querySelector("#season-end-actions");
const openTransferWindow = document.querySelector("#open-transfer-window");
const transferNextAction = document.querySelector("#transfer-next-action");
const seasonWinners = document.querySelector("#season-winners");
let renderedSeasonResult;
const championsTable = document.querySelector("#champions-table");
const championsResults = document.querySelector("#champions-results");
const championsEmpty = document.querySelector("#champions-empty");
const groups = document.querySelector("#groups");
const next = document.querySelector("#next");
const all = document.querySelector("#all");
const reset = document.querySelector("#reset");
const status = document.querySelector("#status");
const live = document.querySelector("#live");
const canon = document.querySelector("#canon");
const storyboard = document.querySelector("#storyboard");

const groupAction = document.querySelector("#group-action");
const groupNext = document.querySelector("#group-next");
const groupAll = document.querySelector("#group-all");
const groupDrawActions = document.querySelector("#group-draw-actions");
const drawSeedOptions = document.querySelector("#draw-seed-options");
const drawPreviewTitle = document.querySelector("#draw-preview-title");
const drawPreviewTeams = document.querySelector("#draw-preview-teams");
const seasonYears = document.querySelector("#season-years");
const screens = [...document.querySelectorAll("[data-screen]")];
const sectionNav = document.querySelector(".section-nav");
const navigation = [...document.querySelectorAll("[data-open-screen]")];
const rankingOptions = [...document.querySelectorAll("[data-ranking-view]")];
const gameModes = document.querySelector("#game-modes");
const gameModeBar = document.querySelector("#game-mode-bar");
const gameModeButtons = [...document.querySelectorAll("[data-select-game-mode]")];
const gameSaveStatus = document.querySelector("#game-save-status");
const manualGameSave = document.querySelector("#manual-game-save");
const saveBoxButtons = [...document.querySelectorAll("[data-open-save-box]")];
const saveBox = document.querySelector("#save-box");
const savedGameList = document.querySelector("#saved-game-list");
const saveBoxEmpty = document.querySelector("#save-box-empty");
const unsavedGameDialog = document.querySelector("#unsaved-game-dialog");
const currentSaveName = document.querySelector("#current-save-name");
const saveDateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" });
let canSaveGame = false;
let gameChangeVersion = 0;
let savedChangeVersion = 0;
let pendingGameSave;
let changingGame = false;

function setGameSaveStatus(state, message) {
  gameSaveStatus.dataset.saveState = state;
  gameSaveStatus.textContent = message;
}

function showUnsavedProgress() {
  const remaining = autoSaveInterval - progress.saveRoundCount % autoSaveInterval;
  setGameSaveStatus("dirty", `저장되지 않은 진행 · 다음 자동 저장까지 ${remaining}라운드`);
}

function markGameChanged() {
  gameChangeVersion++;
  if (canSaveGame) showUnsavedProgress();
}

function recordGameRound() {
  progress.saveRoundCount++;
  markGameChanged();
  if (progress.saveRoundCount % autoSaveInterval === 0) saveCurrentGame("auto");
}

async function saveCurrentGame(type) {
  if (!canSaveGame || !activeGameSlot) return false;
  const { id } = activeGameSlot;
  const version = gameChangeVersion;
  const transferState = transfersEnabled()
    ? { rosters: transferRosters, origins: transferPlayerOrigins, ratingPoints: transferRatingPoints }
    : undefined;
  const write = saveGameSlot(activeGameSlot, progress, transferState, type);
  pendingGameSave = write;
  setGameSaveStatus("saving", "저장 중…");
  try {
    const slot = await write;
    if (activeGameSlot?.id === id) {
      activeGameSlot = slot;
      savedChangeVersion = version;
      if (pendingGameSave === write) {
        if (version !== gameChangeVersion) showUnsavedProgress();
        else setGameSaveStatus("saved", type === "auto" ? "현재 세이브에 자동 저장됐어요." : "현재 세이브에 저장됐어요.");
      }
    }
    return true;
  } catch (error) {
    if (activeGameSlot?.id === id && pendingGameSave === write) {
      const message = error?.name === "SaveConflictError"
        ? "다른 탭에 최신 세이브가 있어요. 세이브박스에서 다시 열어 주세요."
        : "저장에 실패했어요. 브라우저의 저장 공간을 확인해 주세요.";
      setGameSaveStatus("error", message);
    }
    return false;
  } finally {
    if (pendingGameSave === write) pendingGameSave = undefined;
  }
}

function restoreTransferState(state) {
  const stores = [[transferRosters, state?.rosters], [transferPlayerOrigins, state?.origins], [transferRatingPoints, state?.ratingPoints]];
  for (const [store, entries] of stores) {
    store.clear();
    for (const [key, value] of entries ?? []) store.set(key, value);
  }
}

async function restoreGameSaves() {
  try {
    const { activeSlotId } = await loadSaveBox();
    canSaveGame = true;
    if (activeSlotId) {
      const { slot, progress: game, transferState } = await loadGameSlot(activeSlotId);
      activateGame(slot, game, transferState);
      setGameSaveStatus("saved", "저장된 진행 상황을 불러왔어요.");
    } else {
      setGameSaveStatus("idle", "수동 저장과 5라운드마다 자동 저장을 이용할 수 있어요.");
    }
  } catch {
    openGameModes();
    setGameSaveStatus("error", "이 브라우저에서 저장 기록에 접근할 수 없어요.");
  } finally {
    for (const button of [...gameModeButtons, ...saveBoxButtons]) button.disabled = false;
  }
}

function openGameModes() {
  activeGameSlot = null;
  gameMode = null;
  progress = null;
  restoreTransferState();
  for (const screen of screens) screen.hidden = true;
  renderTransfers();
  sectionNav.hidden = gameModeBar.hidden = true;
  gameModes.hidden = false;
  window.scrollTo(0, 0);
  document.querySelector("#game-modes-title").focus({ preventScroll: true });
}

function activateGame(slot, game, transferState) {
  activeGameSlot = slot;
  gameMode = slot.mode;
  progress = game;
  progress.saveRoundCount ??= slot.roundCount ?? 0;
  gameChangeVersion = savedChangeVersion = 0;
  restoreTransferState(transferState);
  if (gameMode === "league") {
    captureConferenceOpeningPower(progress.conferenceLeague);
    prepareLeagueTransferWindow();
  }
  document.querySelector("#current-game-mode").textContent = gameModeLabels[gameMode];
  currentSaveName.textContent = slot.name;
  currentSaveName.hidden = false;
  manualGameSave.disabled = !canSaveGame;
  sectionNav.dataset.gameMode = gameMode;
  gameModes.hidden = true;
  sectionNav.hidden = gameModeBar.hidden = false;

  if (gameMode !== "league") {
    // Refresh the shared awards panel from the selected game's data.
    delete seasonAwards.dataset.season;
    leagueQualified.open = false;
    seasonEnd.querySelector("details").open = false;
    renderLeagueGroupOptions();
    renderRoster();
    render();
  }
  showScreen(progress.activeScreen);
}

async function canLeaveGame() {
  if (pendingGameSave) await pendingGameSave.catch(() => {});
  if (!activeGameSlot || gameChangeVersion === savedChangeVersion) return true;
  document.querySelector("#unsaved-game-copy").textContent = `${activeGameSlot.name}에 저장하지 않은 진행이 있어요.`;
  unsavedGameDialog.querySelector('[value="save"]').disabled = !canSaveGame;
  unsavedGameDialog.returnValue = "cancel";
  const closed = new Promise(resolve => unsavedGameDialog.addEventListener("close", resolve, { once: true }));
  unsavedGameDialog.showModal();
  await closed;
  if (unsavedGameDialog.returnValue === "discard") return true;
  if (unsavedGameDialog.returnValue !== "save") return false;
  return await saveCurrentGame("manual") && gameChangeVersion === savedChangeVersion;
}

async function changeGame(action) {
  if (changingGame) return;
  changingGame = true;
  try {
    if (await canLeaveGame()) await action();
  } catch {
    setGameSaveStatus("error", "세이브를 열 수 없어요. 브라우저 저장 공간을 확인해 주세요.");
  } finally {
    changingGame = false;
  }
}

async function startNewGame(mode) {
  const game = createGameProgress();
  if (mode === "league") {
    game.conferenceLeague = createConferenceSeason(game.season);
    game.activeScreen = "regularSeason";
  }
  let name = gameModeLabels[mode];
  if (canSaveGame) {
    const { slots } = await loadSaveBox();
    name += ` ${slots.filter(slot => slot.mode === mode).length + 1}`;
  }
  activateGame({ id: crypto.randomUUID(), mode, name }, game);
  await saveCurrentGame("initial");
}

function showSaveBoxMessage(message) {
  savedGameList.replaceChildren();
  saveBoxEmpty.hidden = false;
  saveBoxEmpty.textContent = message;
}

async function openSaveBox() {
  if (changingGame || saveBox.open) return;
  showSaveBoxMessage("저장 목록을 불러오는 중…");
  saveBox.showModal();
  try {
    if (!canSaveGame) throw new Error("Storage unavailable.");
    const { slots } = await loadSaveBox();
    if (!slots.length) {
      showSaveBoxMessage("저장된 게임이 없어요. 새 게임을 시작하면 세이브가 생겨요.");
      return;
    }
    saveBoxEmpty.hidden = true;
    savedGameList.replaceChildren(...slots.sort((a, b) => b.updatedAt - a.updatedAt).map(slot => {
      const item = document.createElement("li");
      const current = slot.id === activeGameSlot?.id;
      const summary = leagueElement("div", "", "saved-game-summary");
      const savedTime = saveDateFormat.format(slot.updatedAt);
      const kind = { initial: "새 게임", manual: "수동 저장", auto: "자동 저장" }[slot.saveType];
      summary.append(leagueElement("strong", slot.name),
        leagueElement("div", `${gameModeLabels[slot.mode]} · ${slot.season}년차 · 누적 ${slot.roundCount}라운드`, "saved-game-meta"),
        leagueElement("div", `${savedTime} · ${kind}`, "saved-game-meta"));
      if (current) summary.append(leagueElement("small", "진행 중", "saved-game-current"));
      const button = leagueElement("button", "불러오기");
      button.type = "button";
      button.setAttribute("aria-label", `${slot.name} ${button.textContent}`);
      button.addEventListener("click", () => {
        saveBox.close();
        changeGame(async () => {
          const saved = await loadGameSlot(slot.id);
          await saveGameSelection(slot.id);
          activateGame(saved.slot, saved.progress, saved.transferState);
          setGameSaveStatus("saved", "저장된 진행 상황을 불러왔어요.");
        });
      });
      item.append(summary, button);
      return item;
    }));
  } catch {
    showSaveBoxMessage("이 브라우저에서 세이브 목록을 열 수 없어요.");
  }
}

document.querySelector("#open-game-modes").addEventListener("click", () => changeGame(async () => {
  if (canSaveGame) await saveGameSelection(null);
  openGameModes();
  if (canSaveGame) setGameSaveStatus("idle", "수동 저장과 5라운드마다 자동 저장을 이용할 수 있어요.");
}));
manualGameSave.addEventListener("click", () => saveCurrentGame("manual"));
for (const button of saveBoxButtons) {
  button.disabled = true;
  button.addEventListener("click", openSaveBox);
}
for (const button of gameModeButtons) {
  button.disabled = true;
  button.addEventListener("click", () => changeGame(() => startNewGame(button.dataset.selectGameMode)));
}

function renderScreens() {
  const conference = progress.conferenceLeague;
  const started = progress.leagueGroups.length > 0;
  const available = {
    draw: conference ? null : true,
    groups: conference ? null : true,
    league: conference ? null : started,
    knockout: conference ? null : started && progress.roundsPlayed === pairings.length,
    regularSeason: conference ? true : null,
    playoffs: conference ? conference.playedMatchdays === conference.matchdays.length : null,
    rankings: conference ? conference.playedMatchdays > 0 : started,
    history: progress.seasonResults.length > 0,
    transfers: transfersEnabled() ? true : null,
    squads: true,
    dataCenter: true,
    champions: true
  };
  if (!available[progress.activeScreen]) progress.activeScreen = conference ? "regularSeason" : "draw";
  for (const screen of screens) screen.hidden = screen.dataset.screen !== progress.activeScreen;
  for (const button of navigation) {
    const screen = button.dataset.openScreen;
    button.hidden = available[screen] === null;
    button.disabled = !available[screen];
    button.setAttribute("aria-pressed", String(screen === progress.activeScreen));
  }
}

function showScreen(name) {
  if (!progress) return;
  progress.activeScreen = name;
  renderScreens();
  if (progress.activeScreen === "transfers") renderTransfers();
  if (progress.activeScreen === "history") renderSeasonHistory();
  if (progress.activeScreen === "squads") renderSquads();
  if (progress.activeScreen === "dataCenter") renderDataCenter();
  if (progress.activeScreen === "champions") renderChampions();
  if (progress.activeScreen === "regularSeason") renderConferenceSeason();
  if (progress.activeScreen === "playoffs") renderConferencePlayoffs();
  if (progress.activeScreen === "rankings" && progress.conferenceLeague) {
    const { playedMatchdays, playoffRounds } = progress.conferenceLeague;
    const round = playoffRounds.length ? conferencePlayoffLabels[playoffRounds.length - 1] : `${playedMatchdays}라운드`;
    renderRankingView();
    renderPlayerRankings(`${round} 후`, playedMatchRounds());
  }
  const screen = screens.find(screen => screen.dataset.screen === progress.activeScreen);
  window.scrollTo(0, 0);
  document.getElementById(screen.getAttribute("aria-labelledby") ?? "group-title").focus({ preventScroll: true });
}

for (const button of navigation) {
  button.addEventListener("click", () => showScreen(button.dataset.openScreen));
}
for (const button of rankingOptions) {
  button.addEventListener("click", () => {
    progress.selectedRankingView = button.dataset.rankingView;
    renderRankingView();
  });
}

function renderRankingView() {
  for (const button of rankingOptions) {
    button.setAttribute("aria-pressed", String(button.dataset.rankingView === progress.selectedRankingView));
  }
  const conference = Boolean(progress.conferenceLeague);
  document.querySelector("#ranking-options").hidden = conference;
  document.querySelector("#player-rankings").hidden = !conference && progress.selectedRankingView !== "players";
  tournamentRanking.hidden = conference || progress.selectedRankingView !== "teams";
}

const groupOptions = document.querySelector("#group-options");
const drawGroupButtons = [...letters].map((letter, index) => {
  const button = leagueElement("button", letter);
  button.type = "button";
  button.setAttribute("aria-controls", "groups");
  button.addEventListener("click", () => {
    progress.selectedDrawGroup = index;
    renderDrawGroup();
  });
  groupOptions.append(button);
  return button;
});

function renderDrawGroup() {
  drawGroupButtons.forEach((button, index) => {
    button.setAttribute("aria-pressed", String(index === progress.selectedDrawGroup));
    groups.children[index].hidden = index !== progress.selectedDrawGroup;
  });
}

groupAction.addEventListener("click", () => openLeague(progress.groupView));
leagueStart.addEventListener("click", () => openLeague("draw"));

function openLeague(mode) {
  if (progress.leagueGroups.length && progress.leagueMode === mode) {
    showScreen("league");
    return;
  }
  if (progress.leagueGroups.length) {
    const confirmed = window.confirm("이 편성으로 시작하면 현재 연차의 경기 진행이 초기화돼요. 새 대회를 시작할까요?");
    if (!confirmed) return;
    if (progress.seasonResults.length === progress.season) progress.seasonResults.pop();
    clearLeague();
  }
  startLeague(mode);
}

document.querySelector("#open-knockout").addEventListener("click", () => showScreen("knockout"));
openTransferWindow.addEventListener("click", () => showScreen("transfers"));
document.querySelector("#conference-next-matchday").addEventListener("click", () => {
  if (!advanceConferenceMatchday(progress.conferenceLeague)) return;
  showScreen("regularSeason");
  recordGameRound();
});
document.querySelector("#conference-open-playoffs").addEventListener("click", () => showScreen("playoffs"));
document.querySelector("#conference-midseason-transfers").addEventListener("click", () => showScreen("transfers"));
document.querySelector("#conference-open-transfers").addEventListener("click", () => showScreen("transfers"));
document.querySelector("#conference-next-playoff").addEventListener("click", () => {
  const league = progress.conferenceLeague;
  if (!advanceConferencePlayoffs(league)) return;
  const result = finishConferenceSeason(league);
  if (result) {
    progress.seasonResults.push(result);
    prepareLeagueTransferWindow();
    progress.selectedHistoryYear = progress.seasonResults.length - 1;
  }
  showScreen("playoffs");
  recordGameRound();
});

function prepareLeagueTransferWindow() {
  const index = progress.season - 1;
  const result = progress.seasonResults[index];
  if (!result || Array.isArray(result.transfers)) return;
  progress.seasonResults[index] = { ...result, transfers: planTransferWindow(result) };
}

function advanceLeagueSeason() {
  const result = progress.seasonResults[progress.season - 1];
  if (result?.mode !== "league") return;
  applyTransferWindow(result);
  advanceSeasonYear(result.ranking);
  progress.conferenceLeague = createConferenceSeason(progress.season);
  captureConferenceOpeningPower(progress.conferenceLeague);
  showScreen("regularSeason");
  markGameChanged();
}

document.querySelector("#conference-next-season").addEventListener("click", advanceLeagueSeason);
document.querySelector("#league-transfer-next").addEventListener("click", advanceLeagueSeason);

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
    progress.selectedDrawSeed = index;
    renderDrawPreview();
  });
  drawSeedOptions.append(button);
  return button;
});

function renderDrawPreview() {
  drawSeedButtons.forEach((button, index) => {
    button.setAttribute("aria-pressed", String(index === progress.selectedDrawSeed));
    button.setAttribute("aria-label", `${index + 1}시드 ${progress.draws[index] ? "추첨 결과" : "명단"}`);
  });
  const drawnTeams = progress.draws[progress.selectedDrawSeed];
  drawPreviewTitle.textContent = `${progress.selectedDrawSeed + 1}시드 ${drawnTeams ? "추첨 결과" : "명단"}`;
  const teams = drawnTeams ?? progress.seasonPots[progress.selectedDrawSeed];
  drawPreviewTeams.replaceChildren(...teams.map((team, index) => {
    const item = document.createElement("li");
    const name = leagueElement("span", team, team === coachTeam ? "hanbit" : "");
    if (drawnTeams) {
      const button = leagueElement("button", "");
      button.type = "button";
      button.append(leagueElement("strong", `${letters[index]}조`), name);
      button.addEventListener("click", () => {
        progress.groupView = "draw";
        progress.selectedDrawGroup = index;
        render();
        showScreen("groups");
      });
      item.append(button);
    } else {
      const rank = progress.ranks.has(team) ? `${progress.ranks.get(team)}위` : "미랭크";
      item.append(name, leagueElement("span", rank, "slot-rank"));
    }
    return item;
  }));
}

function render() {
  const isComplete = progress.draws.length === progress.seasonPots.length;
  const started = progress.leagueGroups.length > 0;
  const fixedGroups = progress.groupView !== "draw";
  seasonLabel.textContent = `${progress.season}년차`;
  canon.hidden = progress.season !== 1;
  storyboard.hidden = progress.season !== 1;

  const nextLabel = isComplete ? "추첨 완료" : `${progress.draws.length + 1}시드 추첨 →`;
  next.textContent = nextLabel;
  groupNext.textContent = nextLabel;
  next.disabled = all.disabled = groupNext.disabled = groupAll.disabled = isComplete;
  groupDrawActions.hidden = fixedGroups || isComplete;
  const otherLeague = started && progress.leagueMode !== "draw";
  reset.disabled = progress.draws.length === 0 && (!started || otherLeague);
  reset.textContent = otherLeague ? "내 추첨 초기화" : "초기화";
  leagueStart.hidden = !isComplete;
  leagueStart.textContent = started && !otherLeague ? "조별리그 보기 →" : "조별리그 시작 →";
  renderDrawPreview();
  live.setAttribute("aria-pressed", String(progress.groupView === "draw"));
  canon.setAttribute("aria-pressed", String(progress.groupView === "canon"));
  storyboard.setAttribute("aria-pressed", String(progress.groupView === "test"));
  groups.replaceChildren();

  const qualified = new Set(progress.groupView === progress.leagueMode ? progress.roundOf16.flat() : []);
  let hanbitGroup;
  for (const [groupIndex, letter] of [...letters].entries()) {
    const teams = fixedGroups ? original[groupIndex] : progress.seasonPots.map((_, potIndex) => progress.draws[potIndex]?.[groupIndex]);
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
        rank.textContent = progress.ranks.has(team) ? `${progress.ranks.get(team)}위` : "미랭크";
        row.append(rank);
      }
      list.append(row);
    });
    card.append(heading, list);
    groups.append(card);
  }

  renderDrawGroup();
  const drawProgress = progress.draws.length ? `배정 ${progress.draws.length * 8}/32팀` : "추첨 대기 · 32팀";
  status.textContent = drawProgress;
  const groupProgress = progress.groupView === "test" ? "test · 스토리보드" : fixedGroups ? "원작 조 편성" : drawProgress;
  document.querySelector("#group-progress").textContent = hanbitGroup ? `${groupProgress} · 한빛고 ${hanbitGroup}조` : groupProgress;
  renderLeague();
  groupAction.hidden = !fixedGroups && !isComplete;
  groupAction.textContent = started && progress.leagueMode === progress.groupView ? "조별리그 보기 →" : "조별리그 시작 →";
  renderRankingView();
  renderSeasonProgress();
}

function draw(count) {
  progress.groupView = "draw";
  for (const pot of progress.seasonPots.slice(progress.draws.length, progress.draws.length + count)) {
    progress.draws.push(shuffled(pot));
  }
  progress.selectedDrawSeed = progress.draws.length - 1;
  render();
  markGameChanged();
}
next.addEventListener("click", () => draw(1));
all.addEventListener("click", () => draw(progress.seasonPots.length));
groupNext.addEventListener("click", () => draw(1));
groupAll.addEventListener("click", () => draw(progress.seasonPots.length));

function clearLeague() {
  progress.leagueGroups = [];
  progress.roundsPlayed = 0;
  progress.knockoutStages = [];
  progress.roundOf16 = [];
  progress.selectedKnockoutStage = 0;
  leagueQualified.open = false;
  progress.selectedRankingView = "players";
  seasonEnd.querySelector("details").open = false;
  progress.leagueMode = "draw";
}

function clearSeason() {
  clearLeague();
  progress.draws.length = 0;
  progress.selectedDrawSeed = 0;
  progress.activeScreen = "draw";
  progress.selectedDrawGroup = 0;
  progress.groupView = "draw";
}

reset.addEventListener("click", () => {
  if (progress.leagueGroups.length && progress.leagueMode !== "draw") {
    progress.draws.length = 0;
    progress.selectedDrawSeed = 0;
  } else {
    if (progress.seasonResults.length === progress.season) progress.seasonResults.pop();
    clearSeason();
  }
  render();
  markGameChanged();
});

function renderSeasonProgress() {
  const result = progress.seasonResults[progress.season - 1];
  const hasTransferWindow = gameMode === "transfer" && Array.isArray(result?.transfers);
  seasonEnd.hidden = !result;
  if (result && seasonAwards.dataset.season !== String(progress.season)) {
    seasonAwards.replaceChildren(renderAwards(result.awards));
    seasonAwards.dataset.season = String(progress.season);
  } else if (!result) {
    seasonAwards.replaceChildren();
    delete seasonAwards.dataset.season;
  }
  openTransferWindow.hidden = !hasTransferWindow;
  transferNextAction.hidden = !hasTransferWindow;
  const nextAction = hasTransferWindow ? transferNextAction : seasonEndActions;
  if (seasonNext.parentElement !== nextAction) nextAction.append(seasonNext);
  seasonNext.hidden = !result;
  seasonNext.textContent = `${progress.season + 1}년차 시작 →`;
  seasonEnding.textContent = result
    ? `${progress.season}년차 우승 · ${result.champion}`
    : "";
  progress.selectedHistoryYear = Math.max(0, Math.min(progress.selectedHistoryYear, progress.seasonResults.length - 1));
  renderScreens();
}

function renderChampions() {
  const results = progress.seasonResults;
  championsTable.hidden = results.length === 0;
  championsEmpty.hidden = results.length > 0;
  championsResults.replaceChildren(...results.map(({ champion, runnerUp }, index) => {
    const row = document.createElement("tr");
    const year = leagueElement("th", `${index + 1}년차`);
    year.scope = "row";
    row.append(year, leagueElement("td", champion), leagueElement("td", runnerUp));
    return row;
  }));
}

function archivedTeamForm(entry, regularSeasonOnly = false) {
  const rounds = entry.matchRounds ?? [];
  const selected = regularSeasonOnly ? rounds.filter(({ label }) => label.startsWith("정규리그 ")) : rounds;
  return collectRecentForm(selected.map(({ matches }) => matches));
}

function renderSeasonRanking(entry, index) {
  const previousRanks = index === 0 ? firstSeasonRanks : new Map(
    progress.seasonResults[index - 1].ranking.map((team, position) => [team, position + 1])
  );
  const frame = document.createElement("div");
  frame.className = "season-ranking";
  const comparison = index === 0 ? "최초 순위" : "전년 최종";
  const rankingName = entry.mode === "league" ? "정규리그 종합 순위" : "시즌말 랭킹";
  const table = createRankingTable(`${index + 1}년차 ${rankingName}`, ["최종", "학교", comparison, "변화"]);
  addTeamFormHeading(table);
  const form = archivedTeamForm(entry, entry.mode === "league");
  const body = table.createTBody();
  entry.ranking.forEach((team, position) => {
    const rank = position + 1;
    const previous = previousRanks.get(team);
    const row = appendRankingRow(body, team, [`${rank}위`, team, previous ? `${previous}위` : "미랭크", rankingMovement(previous, rank)]);
    appendTeamForm(row.cells[1], form.get(team));
  });
  renderPagedTable(frame, table);
  return frame;
}

function renderSeasonPlacements(entry) {
  const frame = document.createElement("div");
  frame.className = "season-ranking";
  const isConference = entry.mode === "league";
  const labels = new Map(isConference
    ? [[4, "우승"], [3, "준우승"], [2, "콘퍼런스 결승"], [1, "콘퍼런스 준결승"], [0.5, "플레이오프 1라운드"], [0, "정규리그"]]
    : [[4, "우승"], [3, "준우승"], [2.5, "3위"], [2, "4강"], [1, "8강"], [0.5, "16강"], [0, "조별리그"]]);
  const records = collectTeamRecords(entry);
  const table = createRankingTable("대회 최종 순위", ["순위", "학교", "대회 성적", "승·무·패"]);
  addTeamFormHeading(table);
  const form = archivedTeamForm(entry);
  const body = table.createTBody();
  const teams = [...entry.ranking].sort((a, b) => entry.finishes.get(b) - entry.finishes.get(a));
  let place = 1;
  teams.forEach((team, index) => {
    const finish = entry.finishes.get(team);
    if (index > 0 && finish !== entry.finishes.get(teams[index - 1])) place = index + 1;
    const unresolved = entry.mode === "test" && finish === 2;
    const outcome = finish === 2 && !unresolved && !isConference ? "3·4위전 패" : labels.get(finish);
    const { wins, draws, losses } = records.get(team);
    const row = appendRankingRow(body, team, [unresolved ? "—" : `${place}위`, team, outcome, [wins, draws, losses].join("–")]);
    appendTeamForm(row.cells[1], form.get(team));
  });
  renderPagedTable(frame, table);
  const note = entry.mode === "test"
    ? "원작 결승과 3·4위전에 같은 팀이 기록되어 4위는 미확정으로 표시해요. 승·무·패는 경기 스코어 기준이에요."
    : "같은 단계에서 탈락한 팀은 공동 순위예요. 승·무·패는 경기 스코어 기준이에요.";
  frame.append(leagueElement("p", note, "league-rules"));
  return frame;
}

function renderArchivedConferenceStandings(entry) {
  const section = document.createElement("div");
  const options = leagueElement("div", "", "touch-options");
  options.setAttribute("role", "group");
  options.setAttribute("aria-label", "콘퍼런스 선택");
  const standings = document.createElement("div");
  const form = archivedTeamForm(entry, true);
  const buttons = conferenceNames.map((name, index) => {
    const button = leagueElement("button", name);
    button.type = "button";
    button.addEventListener("click", () => select(index));
    return button;
  });
  function select(index) {
    buttons.forEach((button, position) => button.setAttribute("aria-pressed", String(index === position)));
    standings.replaceChildren(buildConferenceStandingsTable(conferenceNames[index], entry.conferenceStandings[index], form));
  }
  options.append(...buttons);
  section.append(options, standings);
  select(0);
  return section;
}

function renderSeasonArchive(entry, index) {
  const archive = document.createElement("section");
  const title = leagueElement("h3", `${index + 1}년차${entry.mode === "test" ? " · test" : ""} · 우승 ${entry.champion}`);
  const placement = leagueElement("p", `준우승 · ${entry.runnerUp}${entry.third ? ` / 3위 · ${entry.third}` : ""}`, "season-runner-up");
  const options = document.createElement("div");
  options.className = "touch-options archive-options";
  options.setAttribute("role", "group");
  options.setAttribute("aria-label", "시즌 기록 보기");
  const isConference = entry.mode === "league";
  const views = [
    ...(isConference ? [["콘퍼런스 순위", () => renderArchivedConferenceStandings(entry)]] : []),
    [isConference ? "정규리그 종합 순위" : "시즌말 랭킹", () => renderSeasonRanking(entry, index)],
    [isConference ? "플레이오프 순위" : "대회 순위", () => renderSeasonPlacements(entry)],
    ["팀 기록", () => renderSeasonTeams(entry)],
    ["경기 기록", () => renderSeasonMatches(entry.matchRounds)],
    ["선수 기록", () => renderSeasonPlayers(entry)],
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

function renderSeasonHistory() {
  seasonYears.replaceChildren(...progress.seasonResults.map((_, index) => {
    const option = leagueElement("option", `${index + 1}년차`);
    option.value = String(index);
    return option;
  }));
  seasonYears.value = String(progress.selectedHistoryYear);
  renderSeasonYear();
}

function renderSeasonYear() {
  const index = progress.selectedHistoryYear;
  const entry = progress.seasonResults[index];
  if (entry === renderedSeasonResult) return;
  seasonWinners.replaceChildren(renderSeasonArchive(entry, index));
  renderedSeasonResult = entry;
}

seasonYears.addEventListener("change", () => {
  progress.selectedHistoryYear = Number(seasonYears.value);
  renderSeasonYear();
});

function advanceSeasonYear(ranking) {
  progress.ranks = new Map(ranking.map((team, index) => [team, index + 1]));
  progress.season++;
}

seasonNext.addEventListener("click", () => {
  const result = progress.seasonResults[progress.season - 1];
  if (!result) return;
  if (gameMode === "transfer") applyTransferWindow(result);
  advanceSeasonYear(result.ranking);
  progress.seasonPots = Array.from({ length: 4 }, (_, index) => result.ranking.slice(index * 8, index * 8 + 8));
  clearSeason();
  renderRoster();
  render();
  showScreen("draw");
  markGameChanged();
});

live.addEventListener("click", () => {
  progress.groupView = "draw";
  render();
});
canon.addEventListener("click", () => {
  progress.groupView = "canon";
  progress.selectedDrawGroup = original.findIndex(teams => teams.includes(coachTeam));
  render();
});

storyboard.addEventListener("click", () => {
  progress.groupView = "test";
  progress.selectedDrawGroup = original.findIndex(teams => teams.includes(coachTeam));
  render();
});

const roster = document.querySelector("#pots");
const labels = ["작년 1–8위", "작년 9–16위", "작년 17–24위", "추가 시드"];
function renderRoster() {
  roster.replaceChildren();
  const ranges = progress.season === 1 ? labels : [...labels.slice(0, 3), "작년 25–32위"];
  progress.seasonPots.forEach((teams, index) => {
    const details = document.createElement("details");
    details.open = index === 0;
    const heading = document.createElement("summary");
    heading.innerHTML = `${index + 1}시드 <span>${ranges[index]}</span>`;
    const list = document.createElement("ul");
    list.className = "roster";
    teams.forEach(team => {
      const row = document.createElement("li");
      if (progress.ranks.has(team)) {
        const rank = document.createElement("span");
        rank.className = "rank";
        rank.textContent = String(progress.ranks.get(team));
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

restoreGameSaves();
