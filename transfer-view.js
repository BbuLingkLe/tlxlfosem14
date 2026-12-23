function renderTransfers() {
  const root = document.querySelector("#transfer-controls");
  if (gameMode !== "transfer") {
    root.replaceChildren();
    return;
  }

  const explanation = leagueElement("p", "학교 명성, 지난 시즌 성적, 이번 대회 성적과 순위를 바탕으로 대회가 끝나면 이적이 자동으로 결정돼요.", "league-rules");
  const { season, seasonResults } = progress;
  const windows = seasonResults.flatMap(({ transfers }, index) => Array.isArray(transfers)
    ? [{ year: index + 1, transfers }]
    : []).reverse();
  root.replaceChildren(explanation);

  if (!windows.length) {
    root.append(leagueElement("p", "1년차 대회를 마치면 첫 이적 결과를 볼 수 있어요.", "league-rules"));
    return;
  }

  if (seasonResults.length === maxSeasons) {
    root.append(leagueElement("p", "10년 일정이 끝났어요. 지난 이적 결과를 확인할 수 있어요.", "league-rules"));
  }

  const history = leagueElement("section", "", "transfer-history");
  history.setAttribute("aria-labelledby", "transfer-window-title");
  function showWindow({ year, transfers }) {
    const title = leagueElement("h3", `${year}년차 대회 종료 후`);
    title.id = "transfer-window-title";
    const effect = year === season ? `${year + 1}년차 시작부터 반영돼요.` : `${year + 1}년차 시작 때 반영됐어요.`;
    const result = transfers.length ? `${transfers.length}명 이적 · ${effect}` : "이 시기에는 이적한 선수가 없어요.";
    history.replaceChildren(title, leagueElement("p", result, "league-rules"));
    if (!transfers.length) return;

    const list = leagueElement("ul", "", "transfer-list");
    for (const { name, position, source, target } of transfers) {
      const item = leagueElement("li");
      const player = leagueElement("div", "", "transfer-person");
      player.append(leagueElement("strong", name), leagueElement("small", positionNames[position]));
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
      const option = leagueElement("option", `${year}년차 대회 종료 후`);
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
