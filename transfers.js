const transferRosters = new Map();
const transferPlayerOrigins = new Map();
const transferRatingPoints = new Map();
const transferHistory = [];

function getCurrentRoster(team) {
  const roster = gameMode === "transfer" ? transferRosters.get(team) : undefined;
  return roster ?? recordedRosters[team] ?? {};
}

function getPlayerOrigin(team, name) {
  if (gameMode !== "transfer") return team;
  return transferPlayerOrigins.get(playerKey({ team, name })) ?? team;
}

function transferStrength(team) {
  if (gameMode !== "transfer") return 0;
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

function transferPlayer(source, name, target) {
  if (gameMode !== "transfer") return null;
  if (progress.leagueGroups.length || source === target || !allTeams.includes(source) || !allTeams.includes(target)) return null;
  const player = eligibleTransferPlayers(source).find(player => player.name === name);
  if (!player || eligibleTransferPlayers(target).some(player => player.name === name)) return null;

  const { position } = player;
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

  const move = { season: progress.season, name, position, source, target };
  transferHistory.push(move);
  return move;
}

function renderTransfers() {
  const root = document.querySelector("#transfer-controls");
  if (gameMode !== "transfer") {
    root.replaceChildren();
    return;
  }
  const teams = [...allTeams].sort((a, b) => a.localeCompare(b, "ko"));
  const { season, leagueGroups } = progress;
  const started = leagueGroups.length > 0;
  const availability = leagueElement("p", started
    ? `${season}년차 이적 기간이 끝났어요. 다음 시즌을 시작하면 조별리그 전까지 이적할 수 있어요.`
    : `${season}년차 조별리그 시작 전까지 이름이 등록된 선수를 이적시킬 수 있어요.`, "league-rules");
  if (started && season === maxSeasons) {
    availability.textContent = `${season}년차 조별리그가 시작되어 이번 대회의 이적 기간이 끝났어요.`;
  }
  const form = leagueElement("form", "", "league-controls transfer-form");
  const source = leagueElement("select");
  const player = leagueElement("select");
  const target = leagueElement("select");
  const submit = leagueElement("button", "이적 확정", "primary");
  submit.id = "transfer-submit";
  submit.type = "submit";
  const makeOption = (value, label = value) => {
    const option = leagueElement("option", label);
    option.value = value;
    return option;
  };
  for (const [input, id, labelText] of [
    [source, "transfer-source", "보내는 학교"],
    [player, "transfer-player", "선수"],
    [target, "transfer-target", "받는 학교"]
  ]) {
    input.id = id;
    input.required = true;
    const field = leagueElement("div", "", "transfer-field");
    const label = leagueElement("label", labelText);
    label.htmlFor = id;
    field.append(label, input);
    form.append(field);
  }
  source.append(...teams.map(team => makeOption(team)));
  source.value = coachTeam;
  source.disabled = started;
  form.append(submit);

  const message = leagueElement("p", "", "league-rules transfer-status");
  message.setAttribute("role", "status");
  const history = leagueElement("section", "", "transfer-history");
  const historyTitle = leagueElement("h3", "이적 기록");
  historyTitle.id = "transfer-history-title";
  history.setAttribute("aria-labelledby", historyTitle.id);
  const historyList = leagueElement("ul", "", "transfer-list");
  const emptyHistory = leagueElement("p", "이적 기록이 아직 없어요.", "league-rules");
  history.append(historyTitle, emptyHistory, historyList);

  const refreshHistory = () => {
    emptyHistory.hidden = transferHistory.length > 0;
    historyList.replaceChildren(...[...transferHistory].reverse().map(({ season, name, position, source, target }) => {
      const item = leagueElement("li");
      item.append(
        leagueElement("span", `${season}년차 · ${positionNames[position]}`, "transfer-year"),
        leagueElement("strong", name),
        leagueElement("span", `${source} → ${target}`)
      );
      return item;
    }));
  };

  const refreshTargets = () => {
    const selection = target.value;
    const destinations = teams.filter(team => team !== source.value && !eligibleTransferPlayers(team).some(entry => entry.name === player.value));
    target.replaceChildren(makeOption("", "학교 선택"), ...destinations.map(team => makeOption(team)));
    if (destinations.includes(selection)) target.value = selection;
    target.disabled = started || !player.value;
    submit.disabled = started || !player.value || !target.value;
  };

  const refreshPlayers = () => {
    const options = eligibleTransferPlayers(source.value);
    player.replaceChildren(makeOption("", options.length ? "선수 선택" : "등록된 선수 없음"),
      ...options.map(({ name, position }) => makeOption(name, `${name} · ${positionNames[position]}`)));
    player.disabled = started || options.length === 0;
    refreshTargets();
  };

  source.addEventListener("change", () => {
    message.textContent = "";
    refreshPlayers();
  });
  player.addEventListener("change", refreshTargets);
  target.addEventListener("change", () => {
    submit.disabled = started || !player.value || !target.value;
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const move = transferPlayer(source.value, player.value, target.value);
    if (!move) return;
    refreshPlayers();
    refreshHistory();
    message.textContent = `이적 완료 · ${move.name} · ${move.source} → ${move.target}`;
    (player.disabled ? source : player).focus();
  });

  refreshPlayers();
  refreshHistory();
  root.replaceChildren(availability, form, message, history);
}
