function renderSeasonMatches(rounds) {
  const archive = document.createElement("section");
  archive.className = "season-match-archive";
  const selector = document.createElement("select");
  selector.append(...rounds.map(({ label }, index) => {
    const option = leagueElement("option", label);
    option.value = String(index);
    return option;
  }));
  const label = leagueElement("label", "라운드 ");
  label.append(selector);
  const filters = document.createElement("div");
  filters.className = "league-controls";
  filters.append(label);

  const schedule = document.createElement("div");
  schedule.className = "league-schedule";
  const list = document.createElement("ul");
  schedule.append(list);

  const pagination = document.createElement("div");
  pagination.className = "table-pager";
  const previous = leagueElement("button", "이전");
  const status = leagueElement("span", "");
  status.setAttribute("role", "status");
  const next = leagueElement("button", "다음");
  previous.type = next.type = "button";
  pagination.append(previous, status, next);
  archive.append(filters, schedule, pagination);

  const pageSize = 4;
  let page = 0;
  function showPage() {
    const matches = rounds[Number(selector.value)]?.matches ?? [];
    const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
    const start = page * pageSize;
    list.replaceChildren(...matches.slice(start, start + pageSize).map(match => {
      const item = document.createElement("li");
      if (match.archiveLabel) {
        item.append(leagueElement("small", match.archiveLabel, "archive-match-note"));
      }
      item.append(
        leagueElement("span", match.home),
        leagueElement("strong", match.score.join(" : ")),
        leagueElement("span", match.away)
      );
      if (match.winner && match.score[0] === match.score[1]) {
        const decision = match.decision ?? "승부차기 승리";
        item.append(leagueElement("small", `${match.winner} ${decision}`, "archive-match-note"));
      }
      if (match.playerStats) item.append(matchPlayerDetails(match));
      return item;
    }));
    previous.disabled = page === 0;
    next.disabled = page === pageCount - 1;
    status.textContent = matches.length ? `${page + 1} / ${pageCount} · ${matches.length}경기` : "경기 없음";
    previous.hidden = next.hidden = pageCount === 1;
  }
  selector.addEventListener("change", () => {
    page = 0;
    showPage();
  });
  previous.addEventListener("click", () => {
    page--;
    showPage();
  });
  next.addEventListener("click", () => {
    page++;
    showPage();
  });
  showPage();
  return archive;
}
