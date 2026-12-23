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

function collectTeamRecords(entry) {
  const records = new Map();
  function teamRecord(team) {
    if (!records.has(team)) {
      records.set(team, { played: 0, wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0, difference: 0 });
    }
    return records.get(team);
  }
  function recordResult(team, scored, conceded) {
    const record = teamRecord(team);
    record.played++;
    record.scored += scored;
    record.conceded += conceded;
    record.difference += scored - conceded;
    if (scored > conceded) record.wins++;
    else if (scored < conceded) record.losses++;
    else record.draws++;
  }
  for (const team of entry.ranking ?? []) teamRecord(team);
  for (const { matches } of entry.matchRounds ?? []) {
    for (const { home, away, score } of matches) {
      if (!score) continue;
      recordResult(home, score[0], score[1]);
      recordResult(away, score[1], score[0]);
    }
  }
  return records;
}

function renderSeasonTeams(entry) {
  const archive = leagueElement("section", "", "season-team-records");
  const records = collectTeamRecords(entry);
  const selector = document.createElement("select");
  const all = leagueElement("option", "전체 학교");
  all.value = "";
  selector.append(all);
  const schools = [...records.keys()].sort((a, b) => a.localeCompare(b, "ko"));
  selector.append(...schools.map(team => leagueElement("option", team)));
  const label = leagueElement("label", "학교 ");
  label.append(selector);
  const filters = leagueElement("div", "", "league-controls");
  filters.append(label);
  const summary = leagueElement("div", "", "season-ranking");
  const fixtures = leagueElement("div", "", "season-team-fixtures");
  archive.append(filters, summary, fixtures);

  function showTeam() {
    const selected = selector.value;
    const table = createRankingTable("시즌 팀 기록", ["학교", "경기", "승·무·패", "득점", "실점", "득실"]);
    const body = table.createTBody();
    for (const [team, record] of records) {
      if (selected && team !== selected) continue;
      const { played, wins, draws, losses, scored, conceded, difference } = record;
      appendRankingRow(body, team, [
        team, played, [wins, draws, losses].join("–"), scored, conceded,
        difference > 0 ? `+${difference}` : difference
      ]);
    }
    renderPagedTable(summary, table);
    summary.append(leagueElement("p", "승·무·패는 경기 스코어 기준이에요.", "league-rules"));
    fixtures.replaceChildren();
    if (selected) {
      const rounds = (entry.matchRounds ?? []).map(({ label, matches }) => ({
        label, matches: matches.filter(({ home, away, score }) => score && (home === selected || away === selected))
      })).filter(({ matches }) => matches.length);
      if (rounds.length) {
        const details = document.createElement("details");
        details.append(leagueElement("summary", "팀 경기 기록"), renderSeasonMatches(rounds));
        fixtures.append(details);
      }
    }
  }
  selector.addEventListener("change", showTeam);
  showTeam();
  return archive;
}
