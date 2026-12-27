function renderTransfers() {
  const root = document.querySelector("#transfer-controls");
  const leagueNextAction = document.querySelector("#league-transfer-next-action");
  leagueNextAction.hidden = true;
  if (!transfersEnabled()) {
    root.replaceChildren();
    return;
  }

  const { season, seasonResults } = progress;
  const league = gameMode === "league";
  if (league && Array.isArray(seasonResults[season - 1]?.transfers)) {
    leagueNextAction.hidden = false;
    document.querySelector("#league-transfer-next").textContent = `${season + 1}년차 시작 →`;
  }
  const explanation = leagueElement("p", league
    ? "리그 결승이 끝나면 학교 명성, 지난 시즌 성적, 이번 시즌 성적과 순위를 바탕으로 이적이 자동으로 결정돼요."
    : "학교 명성, 지난 시즌 성적, 이번 대회 성적과 순위를 바탕으로 대회가 끝나면 이적이 자동으로 결정돼요.", "league-rules");
  const windows = seasonResults.flatMap(({ transfers }, index) => Array.isArray(transfers)
    ? [{ year: index + 1, transfers }]
    : []).reverse();
  root.replaceChildren(explanation);

  if (!windows.length) {
    const firstWindow = league ? `${season}년차 리그 결승을 마치면` : "1년차 대회를 마치면";
    root.append(leagueElement("p", `${firstWindow} 첫 이적 결과를 볼 수 있어요.`, "league-rules"));
    return;
  }

  const history = leagueElement("section", "", "transfer-history");
  history.setAttribute("aria-labelledby", "transfer-window-title");
  const windowTitle = year => `${year}년차 ${league ? "리그 결승 후" : "대회 종료 후"}`;
  function showWindow({ year, transfers }) {
    const title = leagueElement("h3", windowTitle(year));
    title.id = "transfer-window-title";
    const effect = year === season ? `${year + 1}년차 시작부터 반영돼요.` : `${year + 1}년차 시작 때 반영됐어요.`;
    const result = transfers.length ? `${transfers.length}명 이적 · ${effect}` : "이 시기에는 이적한 선수가 없어요.";
    history.replaceChildren(title, leagueElement("p", result, "league-rules"));
    if (!transfers.length) return;

    const list = leagueElement("ul", "", "transfer-list");
    for (const { name, position, source, target, originalTeam = source } of transfers) {
      const item = leagueElement("li");
      const player = leagueElement("div", "", "transfer-person");
      const team = year === season ? source : target;
      player.append(playerNameElement({ name, team, originalTeam }, "strong"), leagueElement("small", positionNames[position]));
      const schools = leagueElement("div", "", "transfer-schools");
      schools.append(leagueElement("span", source), leagueElement("span", "→"), leagueElement("strong", target));
      item.append(player, schools);
      list.append(item);
    }
    history.append(list);
  }

  if (windows.length > 1) {
    const filters = leagueElement("div", "", "league-controls");
    const label = leagueElement("label", "이적 시기");
    const selector = leagueElement("select", "", "transfer-season-select");
    selector.id = label.htmlFor = "transfer-season-select";
    for (const { year } of windows) {
      const option = leagueElement("option", windowTitle(year));
      option.value = String(year);
      selector.append(option);
    }
    selector.addEventListener("change", () => showWindow(windows[selector.selectedIndex]));
    filters.append(label, selector);
    root.append(filters);
  }
  root.append(history);
  showWindow(windows[0]);
}
