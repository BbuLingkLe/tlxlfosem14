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
    ? `정규리그 ${midseasonTransferRounds.first}~${midseasonTransferRounds.last}라운드 종료 후 간이 시장이 열려요. 학교 명성과 성적에 따라 예산이 정해지고, 이적료는 판매 학교의 예산으로 들어가요. 하위권 학교는 가끔 특별 투자를 받아요. 리그 결승 후에는 시즌 종료 이적 시장이 열려요.`
    : "학교 명성, 지난 시즌 성적, 이번 대회 성적과 순위를 바탕으로 대회가 끝나면 이적이 자동으로 결정돼요.", "league-rules");
  const windows = seasonResults.flatMap(({ transfers, midseasonTransfers }, index) => {
    const year = index + 1;
    const rounds = (midseasonTransfers ?? []).map(window => ({ year, ...window }));
    if (Array.isArray(transfers)) rounds.push({ year, transfers });
    return rounds;
  });
  if (league && !seasonResults[season - 1]) {
    windows.push(...(progress.conferenceLeague.midseasonTransfers ?? []).map(window => ({ year: season, ...window })));
  }
  windows.reverse();
  root.replaceChildren(explanation);

  if (!windows.length) {
    const empty = league ? "저장된 이적 내역이 없어요." : "1년차 대회를 마치면 첫 이적 결과를 볼 수 있어요.";
    root.append(leagueElement("p", empty, "league-rules"));
    return;
  }

  const history = leagueElement("section", "", "transfer-history");
  history.setAttribute("aria-labelledby", "transfer-window-title");
  const windowTitle = ({ year, round }) =>
    `${year}년차 ${round ? `${round}라운드 종료 후` : league ? "리그 결승 후" : "대회 종료 후"}`;
  function showWindow(window) {
    const { year, round, transfers, investment, power } = window;
    const title = leagueElement("h3", windowTitle(window));
    title.id = "transfer-window-title";
    const effect = round ? `${round + 1}라운드부터 새 소속으로 출전해요.`
      : year === season ? `${year + 1}년차 시작부터 반영돼요.` : `${year + 1}년차 시작 때 반영됐어요.`;
    const result = transfers.length ? `${transfers.length}명 이적 · ${effect}` : "이 시기에는 이적한 선수가 없어요.";
    history.replaceChildren(title, leagueElement("p", result, "league-rules"));
    if (investment) {
      history.append(leagueElement("p", `특별 투자 · ${investment.team} +${investment.amount} 크레딧`, "transfer-investment"));
    }
    if (!transfers.length) return;

    const list = leagueElement("ul", "", "transfer-list");
    for (const { name, position, source, target, originalTeam = source, fee, sponsored } of transfers) {
      const item = leagueElement("li");
      const player = leagueElement("div", "", "transfer-person");
      const team = !round && year === season ? source : target;
      player.append(playerNameElement({ name, team, originalTeam }, "strong"), leagueElement("small", positionNames[position]));
      const schools = leagueElement("div", "", "transfer-schools");
      schools.append(leagueElement("span", source), leagueElement("span", "→"), leagueElement("strong", target));
      if (fee !== undefined) {
        schools.append(leagueElement("small", `이적료 ${fee} 크레딧${sponsored ? " · 특별 투자 영입" : ""}`, "transfer-fee"));
      }
      if (power) {
        for (const school of [source, target]) {
          const from = power.before.get(school);
          const to = power.after.get(school);
          schools.append(leagueElement("small",
            `${school} · ${from.conference} 예상 ${from.projectedRank}위 → ${to.projectedRank}위`, "transfer-power"));
        }
      }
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
    for (const window of windows) {
      const option = leagueElement("option", windowTitle(window));
      option.value = window.round ? `${window.year}-${window.round}` : String(window.year);
      selector.append(option);
    }
    selector.addEventListener("change", () => showWindow(windows[selector.selectedIndex]));
    filters.append(label, selector);
    root.append(filters);
  }
  root.append(history);
  showWindow(windows[0]);
}
