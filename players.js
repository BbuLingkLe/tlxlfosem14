const formation = { GK: 1, DF: 4, MF: 3, FW: 3 };
const positionNames = { GK: "골키퍼", DF: "수비수", MF: "미드필더", FW: "공격수" };
const scoringWeights = { GK: 0, DF: 1, MF: 3, FW: 7 };
const assistWeights = { GK: 0, DF: 2, MF: 7, FW: 4 };
const colorTierAbilities = {
  inago: 82,
  sky: 75,
  white: 60,
  miracle: 55,
  blueEmphasis: 53,
  skin: 50,
  purple: 50,
  blueBold: 46,
  yellow: 46,
  blue: 44,
  green: 42,
  pink: 41
};
const individualPlayerAbilities = {
  "강원 혜신외고": { 조현우: 100, 조유찬: 85 },
  "서울 한빛고": { 김성우: 68 }
};

function playerAbility(player) {
  const school = player.originalTeam ?? player.team;
  return player.storyAbility ?? (standoutPlayers.get(school)?.includes(player.name) ? 50 : 40);
}

function getRecordedPlayerTier(team, name, originalTeam) {
  // 문보민의 하늘색 등급은 혜신외고 이적 후 명단에 해당한다.
  const tierTeam = name === "문보민" && originalTeam === "경남 부산고" && team === hyesin ? team : originalTeam;
  return recordedPlayerTiers[tierTeam]?.[name];
}

function getStoryAbility(team, name, originalTeam = team) {
  return individualPlayerAbilities[originalTeam]?.[name] ?? colorTierAbilities[getRecordedPlayerTier(team, name, originalTeam)];
}

function playerNameElement(player, tag = "span") {
  const element = leagueElement(tag, player.name);
  if (player.isSlot) return element;

  const { team, name, originalTeam = team } = player;
  // The three individually rated players also use the source's sky-blue lettering.
  const tier = individualPlayerAbilities[originalTeam]?.[name] !== undefined
    ? "sky"
    : getRecordedPlayerTier(team, name, originalTeam);
  if (tier) element.classList.add("player-name", `player-name--${tier}`);
  return element;
}

function getPositionPlayers(team, position) {
  const names = getCurrentRoster(team)[position] ?? [];
  return names.map(name => {
    const originalTeam = getPlayerOrigin(team, name);
    return { team, name, position, originalTeam, storyAbility: getStoryAbility(team, name, originalTeam) };
  });
}

function selectLineup(team) {
  const starters = [];
  const bench = [];
  for (const [position, count] of Object.entries(formation)) {
    const players = getPositionPlayers(team, position);
    const ordered = shuffled(players).sort((a, b) => playerAbility(b) - playerAbility(a));
    for (let index = players.length; index < count; index++) {
      ordered.push({ team, name: `${positionNames[position]} ${index + 1}`, position, isSlot: true });
    }
    starters.push(...ordered.slice(0, count));
    bench.push(...ordered.slice(count));
  }

  const available = shuffled(bench.filter(player => player.position !== "GK"));
  const count = available.length ? 1 + Math.floor(Math.random() * Math.min(available.length, 3)) : 0;
  const replaceable = [...starters];
  const substitutions = available.slice(0, count).map(incoming => {
    const candidates = replaceable.filter(player => player.position === incoming.position);
    const outgoing = pickWeightedPlayer(candidates, player => 2 ** ((40 - playerAbility(player)) / 12));
    replaceable.splice(replaceable.indexOf(outgoing), 1);
    return { minute: 60 + Math.floor(Math.random() * 25), outgoing, incoming };
  }).sort((a, b) => a.minute - b.minute);
  return { team, starters, substitutions };
}

function playersAtMinute(lineup, minute) {
  return lineup.starters.map(player => {
    const substitution = lineup.substitutions.find(change => change.outgoing === player);
    return substitution && minute >= substitution.minute ? substitution.incoming : player;
  });
}

function pickWeightedPlayer(players, weightFor) {
  const chances = players.map(weightFor);
  let roll = Math.random() * chances.reduce((total, chance) => total + chance, 0);
  for (const [index, chance] of chances.entries()) {
    roll -= chance;
    if (roll < 0) return players[index];
  }
  return players.at(-1);
}

function pickPlayer(players, weights) {
  return pickWeightedPlayer(players, player => weights[player.position] * 2 ** ((playerAbility(player) - 40) / 12));
}

function recordPlayerStats(match) {
  if (match.playerStats) return;
  const lineups = [selectLineup(match.home), selectLineup(match.away)];
  const events = [];
  const performance = lineups.flatMap((lineup, side) => {
    const starters = lineup.starters.map(player => {
      const change = lineup.substitutions.find(substitution => substitution.outgoing === player);
      return { player, minutesPlayed: change?.minute ?? 90 };
    });
    const replacements = lineup.substitutions.map(({ incoming, minute }) => ({
      player: incoming, minutesPlayed: 90 - minute
    }));
    return starters.concat(replacements).map(({ player, minutesPlayed }) => {
      const defender = player.position === "GK" || player.position === "DF";
      const cleanSheets = Number(defender && minutesPlayed >= 60 && match.score[1 - side] === 0);
      const abilityImpact = Math.random() * 1.5 + (playerAbility(player) - 40) / 18;
      const impact = abilityImpact * minutesPlayed / 90 + 1.5 * cleanSheets;
      return { ...player, minutesPlayed, goals: 0, assists: 0, cleanSheets, impact };
    });
  });
  const entries = new Map(performance.map(record => [playerKey(record), record]));
  lineups.forEach((lineup, side) => {
    for (let index = 0; index < match.score[side]; index++) {
      const minute = 1 + Math.floor(Math.random() * 90);
      const active = playersAtMinute(lineup, minute);
      const scorer = pickPlayer(active, scoringWeights);
      const assistant = Math.random() < 0.75
        ? pickPlayer(active.filter(player => player !== scorer), assistWeights)
        : null;
      events.push({ minute, scorer, assistant });
      if (!scorer.isSlot) entries.get(playerKey(scorer)).goals++;
      if (assistant && !assistant.isSlot) entries.get(playerKey(assistant)).assists++;
    }
  });
  for (const record of performance) record.impact += 3 * record.goals + 2 * record.assists;
  const mvp = [...performance].sort((a, b) => b.impact - a.impact)[0];
  match.playerStats = { events: events.sort((a, b) => a.minute - b.minute), lineups, performance, mvp };
}

function playerKey(player) {
  return `${player.team}|${player.name}`;
}

function playerIdentityKey({ originalTeam, team, name, isSlot }) {
  return `${isSlot ? team : originalTeam ?? team}|${name}`;
}

const playerTotalFields = [
  "played", "goals", "assists", "conceded", "cleanSheets", "mvpCount", "minutes", "ratingSum", "ratedMatches"
];

function addPlayerTotals(total, record) {
  for (const field of playerTotalFields) total[field] = (total[field] ?? 0) + (record[field] ?? 0);
}

function combinePlayerStints(records) {
  const totals = new Map();
  for (const record of records) {
    const key = playerIdentityKey(record);
    const total = totals.get(key);
    if (!total) totals.set(key, { ...record });
    else {
      addPlayerTotals(total, record);
      total.team = record.team;
      total.storyAbility = record.storyAbility;
    }
  }
  return totals;
}

function matchPlayerRating(match, player) {
  const side = player.team === match.home ? 0 : 1;
  const conceded = match.score[1 - side];
  const result = Math.sign(match.score[side] - conceded);
  const defends = player.position === "GK" || player.position === "DF";
  const defendingPenalty = defends ? 0.12 * Math.min(conceded, 4) * player.minutesPlayed / 90 : 0;
  return Math.max(1, Math.min(10, 6 + 0.28 * player.impact + 0.2 * result - defendingPenalty));
}

function collectPlayerTotals(matches) {
  const players = new Map();
  for (const match of matches) {
    const { playerStats } = match;
    for (const matchRecord of playerStats.performance) {
      const key = playerKey(matchRecord);
      const { team, name, position, isSlot, storyAbility, originalTeam, goals, assists, cleanSheets } = matchRecord;
      const record = players.get(key) ?? {
        team, name, position, isSlot, storyAbility, originalTeam,
        played: 0, goals: 0, assists: 0, conceded: 0, cleanSheets: 0, mvpCount: 0,
        minutes: 0, ratingSum: 0, ratedMatches: 0
      };
      record.played++;
      record.goals += goals;
      record.assists += assists;
      record.cleanSheets += cleanSheets;
      if (position === "GK") record.conceded += match.score[team === match.home ? 1 : 0];
      record.mvpCount += Number(key === playerKey(playerStats.mvp));
      if (!isSlot) {
        record.minutes += matchRecord.minutesPlayed;
        record.ratingSum += matchPlayerRating(match, matchRecord);
        record.ratedMatches++;
      }
      players.set(key, record);
    }
  }
  return players;
}

const reconstructedSeasonPlayers = new WeakMap();

function seasonPlayerTotals(entry) {
  const { players, matchRounds } = entry;
  if (!matchRounds?.length || players?.every(({ position, ratedMatches, conceded, cleanSheets }) =>
    ratedMatches !== undefined && (position !== "GK" || (conceded !== undefined && cleanSheets !== undefined)))) {
    return players ?? [];
  }
  if (!reconstructedSeasonPlayers.has(entry)) {
    const totals = collectPlayerTotals(matchRounds.flatMap(({ matches }) => matches));
    reconstructedSeasonPlayers.set(entry, [...totals.values()]);
  }
  return reconstructedSeasonPlayers.get(entry);
}

function seasonPlayerHonors(result, school, playedFor, matchesPlayer) {
  const honors = [];
  const { mvp, scorers = [], assistants = [], bestXI = [] } = result.awards ?? {};
  for (const [label, candidates, field, unit] of [
    ["대회 MVP", [mvp]], ["득점왕", scorers, "goals", "골"],
    ["도움왕", assistants, "assists", "도움"], ["베스트 11", bestXI]
  ]) {
    const winner = candidates.find(record => record && matchesPlayer(record, playedFor.has(record.team)));
    if (!winner) continue;
    const detail = winner[field] > 0 ? `${winner[field]}${unit}` : "";
    honors.push({ label, team: winner.team, detail });
  }
  if (playedFor.has(school)) {
    const placement = school === result.champion ? "우승"
      : school === result.runnerUp ? "준우승" : school === result.third ? "3위" : "";
    if (placement) honors.push({ label: `팀 ${placement}`, team: school });
  }
  return honors;
}

function getPlayerProfile(player) {
  const emptyStats = () => ({
    played: 0, goals: 0, assists: 0, conceded: 0, cleanSheets: 0,
    minutes: 0, mvpCount: 0, ratingSum: 0, ratedMatches: 0
  });
  const current = emptyStats();
  const career = emptyStats();
  const previousSeasons = [];
  const transfers = [];
  const honors = [];
  const origin = player.originalTeam ?? player.team;
  let school = origin;
  const matchesPlayer = (record, matchesSchool) => !record.isSlot && record.name === player.name
    && (record.originalTeam ? record.originalTeam === origin : matchesSchool);
  function recordMoves(moves, season, round) {
    for (const move of moves) {
      if (!matchesPlayer(move, move.source === school)) continue;
      transfers.push({
        season, round, source: move.source, target: move.target,
        pending: round === undefined && season === progress.season
      });
      school = move.target;
    }
  }
  function sumSeason(total, records, season, midseasonTransfers = []) {
    const schools = new Set([school]);
    for (const { round, transfers: moves } of midseasonTransfers) {
      recordMoves(moves, season, round);
      schools.add(school);
    }
    const playedFor = new Set();
    for (const record of records) {
      if (!matchesPlayer(record, schools.has(record.team))) continue;
      addPlayerTotals(total, record);
      playedFor.add(record.team);
    }
    return playedFor;
  }
  const displayStats = ({ ratingSum, ratedMatches, ...stats }) => ({
    ...stats, rating: ratedMatches ? ratingSum / ratedMatches : null
  });

  if (!player.isSlot && progress) {
    for (const [index, result] of progress.seasonResults.entries()) {
      const season = index + 1;
      const records = seasonPlayerTotals(result);
      const isCurrent = season === progress.season;
      const stats = isCurrent ? current : emptyStats();
      const playedFor = sumSeason(stats, records, season, result.midseasonTransfers);
      if (!isCurrent) {
        const team = playedFor.size ? [...playedFor].join(" → ") : school;
        addPlayerTotals(career, stats);
        previousSeasons.push({ season, team, stats: displayStats(stats) });
      }
      const awards = seasonPlayerHonors(result, school, playedFor, matchesPlayer);
      if (awards.length) honors.push({ season, competition: result.mode === "league" ? "리그" : "전국대회", awards });
      recordMoves(result.transfers ?? [], season);
    }
    if (!progress.seasonResults[progress.season - 1]) {
      const live = collectPlayerTotals(playedMatchRounds().flat());
      sumSeason(current, live.values(), progress.season, progress.conferenceLeague?.midseasonTransfers);
    }
  }
  addPlayerTotals(career, current);
  previousSeasons.reverse();
  honors.reverse();
  return { current: displayStats(current), career: displayStats(career), previousSeasons, transfers, honors };
}

function tournamentAwards(players) {
  const entries = [...combinePlayerStints(players).values()];
  const impact = player => 3 * player.goals + 2 * player.assists + 1.5 * player.cleanSheets + 3 * player.mvpCount;
  const ordered = entries.sort((a, b) => impact(b) - impact(a) || b.mvpCount - a.mvpCount);
  const leaders = field => {
    const max = Math.max(0, ...entries.map(player => player[field]));
    return max ? entries.filter(player => player[field] === max) : [];
  };
  return {
    mvp: ordered[0],
    scorers: leaders("goals"),
    assistants: leaders("assists"),
    bestXI: Object.entries(formation).flatMap(([position, count]) =>
      ordered.filter(player => player.position === position).slice(0, count))
  };
}

const playerRankingViews = [
  { field: "goals", label: "득점", title: "득점 순위" },
  { field: "assists", label: "도움", title: "도움 순위" },
  { field: "mvpCount", label: "MVP", title: "경기 MVP 순위" }
];
const playerRankingPageSize = 6;
const playerRankingPages = Object.fromEntries(playerRankingViews.map(({ field }) => [field, 0]));
let activePlayerRanking = "goals";

function rankedPlayers(totals, field) {
  const leaders = [...totals.values()]
    .filter(player => !player.isSlot && player[field] > 0)
    .sort((a, b) => b[field] - a[field] || a.name.localeCompare(b.name, "ko") || a.team.localeCompare(b.team, "ko"));
  let rank = 1;
  return leaders.map((player, index) => {
    if (index > 0 && player[field] !== leaders[index - 1][field]) rank = index + 1;
    return { player, rank };
  });
}

function playerRankingTable(title, field, entries, latest) {
  const frame = document.createElement("div");
  frame.className = "ranking-scroll player-ranking-page";
  if (!entries.length) {
    frame.append(leagueElement("p", "집계된 기록이 없어요.", "league-rules"));
    return frame;
  }

  const table = createRankingTable(title, ["순위", "선수", "경기", "누적", "이번 라운드"]);
  const body = table.createTBody();
  for (const { player, rank } of entries) {
    const change = latest.get(playerIdentityKey(player))?.[field] ?? 0;
    const row = body.insertRow();
    if (rank === 1) row.classList.add("player-ranking-leader");
    const name = document.createElement("td");
    name.append(playerNameElement(player, "strong"), leagueElement("small", player.team));
    const recent = leagueElement("td", change > 0 ? `+${change}` : "–");
    if (change) recent.className = "player-ranking-gain";
    row.append(
      leagueElement("td", `${rank}위`), name, leagueElement("td", player.played),
      leagueElement("td", player[field]), recent
    );
  }
  frame.append(table);
  return frame;
}

function renderPlayerRankings(roundLabel, matchRounds) {
  document.querySelector("#player-ranking-update").textContent = roundLabel;
  if (matchRounds.length === 0) {
    activePlayerRanking = "goals";
    for (const { field } of playerRankingViews) playerRankingPages[field] = 0;
  }
  const totals = combinePlayerStints(collectPlayerTotals(matchRounds.flat()).values());
  const latest = combinePlayerStints(collectPlayerTotals(matchRounds.at(-1) ?? []).values());
  const rankings = new Map(playerRankingViews.map(({ field }) => [field, rankedPlayers(totals, field)]));

  const section = document.createElement("div");
  const tabs = leagueElement("div", "", "player-ranking-tabs");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "개인 순위 종목");
  const tableBody = document.createElement("div");
  const pagination = leagueElement("div", "", "player-ranking-pages");
  pagination.setAttribute("role", "group");
  pagination.setAttribute("aria-label", "개인 순위 페이지");
  const previous = leagueElement("button", "이전");
  const next = leagueElement("button", "다음");
  previous.type = "button";
  next.type = "button";
  const status = document.createElement("span");
  status.setAttribute("role", "status");
  pagination.append(previous, status, next);

  const buttons = playerRankingViews.map(({ field, label }) => {
    const button = leagueElement("button", label);
    button.type = "button";
    button.addEventListener("click", () => {
      activePlayerRanking = field;
      showPage();
    });
    tabs.append(button);
    return { field, button };
  });

  function showPage() {
    const { field, title } = playerRankingViews.find(view => view.field === activePlayerRanking);
    const entries = rankings.get(field);
    const totalPages = Math.max(1, Math.ceil(entries.length / playerRankingPageSize));
    const page = Math.min(playerRankingPages[field], totalPages - 1);
    playerRankingPages[field] = page;
    const start = page * playerRankingPageSize;
    buttons.forEach(({ field: buttonField, button }) => {
      button.setAttribute("aria-pressed", String(buttonField === field));
    });
    tableBody.replaceChildren(playerRankingTable(title, field, entries.slice(start, start + playerRankingPageSize), latest));
    pagination.hidden = totalPages === 1;
    previous.disabled = page === 0;
    next.disabled = page === totalPages - 1;
    status.textContent = `${page + 1} / ${totalPages} 페이지`;
  }

  previous.addEventListener("click", () => {
    playerRankingPages[activePlayerRanking]--;
    showPage();
  });
  next.addEventListener("click", () => {
    playerRankingPages[activePlayerRanking]++;
    showPage();
  });
  section.append(tabs, tableBody, pagination);
  showPage();
  document.querySelector("#player-ranking-tables").replaceChildren(section);
}

function renderSeasonPlayers(entry) {
  const section = leagueElement("section", "", "season-player-records");
  section.setAttribute("aria-label", "시즌 선수 기록");
  const recorded = seasonPlayerTotals(entry).filter(player => !player.isSlot);
  const schoolNames = [...new Set([...entry.ranking, ...recorded.map(player => player.team)])]
    .sort((a, b) => a.localeCompare(b, "ko"));
  const label = leagueElement("label", "학교 ", "season-player-control");
  const filter = document.createElement("select");
  const allSchools = leagueElement("option", "전체 학교");
  allSchools.value = "";
  filter.append(allSchools);
  for (const school of schoolNames) filter.append(leagueElement("option", school));
  label.append(filter);
  const results = leagueElement("div", "", "season-ranking season-player-table");
  section.append(label, results);

  function renderPlayers() {
    const filtered = filter.value ? recorded.filter(player => player.team === filter.value)
      : [...combinePlayerStints(recorded).values()];
    filtered.sort((a, b) => (b.goals + b.assists) - (a.goals + a.assists)
      || b.goals - a.goals
      || a.name.localeCompare(b.name, "ko")
      || a.team.localeCompare(b.team, "ko"));
    if (!filtered.length) {
      results.replaceChildren(leagueElement("p", "이름이 등록된 출전 선수가 없어요.", "league-rules"));
      return;
    }
    const hasKeepers = filtered.some(({ position }) => position === "GK");
    const goalkeeperColumns = hasKeepers ? ["실점", "클린시트"] : [];
    const table = createRankingTable("시즌 선수 기록", ["포지션", "선수", "경기", "득점", "도움", ...goalkeeperColumns, "MVP"]);
    table.classList.toggle("season-goalkeeper-stats", hasKeepers);
    const body = table.createTBody();
    for (const player of filtered) {
      const row = body.insertRow();
      if (player.team === coachTeam) row.className = "hanbit";
      const name = document.createElement("td");
      const school = player.storyAbility ? `${player.team} · 능력치 ${player.storyAbility}` : player.team;
      name.append(playerNameElement(player, "strong"), leagueElement("small", school));
      row.append(
        leagueElement("td", player.position), name, leagueElement("td", player.played),
        leagueElement("td", player.goals), leagueElement("td", player.assists)
      );
      if (hasKeepers) {
        const keeper = player.position === "GK";
        row.append(leagueElement("td", keeper ? player.conceded ?? "—" : "—"),
          leagueElement("td", keeper ? player.cleanSheets ?? "—" : "—"));
      }
      row.append(leagueElement("td", player.mvpCount));
    }
    renderPagedTable(results, table);
  }

  filter.addEventListener("change", renderPlayers);
  renderPlayers();
  return section;
}

function matchPlayerDetails(match, label = "선수 기록") {
  const details = document.createElement("details");
  details.className = "match-player-details";
  const { events, lineups, mvp } = match.playerStats;
  const mvpLine = leagueElement("p", "최우수 선수 · ");
  mvpLine.append(playerNameElement(mvp), ` (${mvp.team})`);
  details.append(leagueElement("summary", label), mvpLine);
  if (!events.length) details.append(leagueElement("p", "득점 없음"));
  for (const { minute, scorer, assistant } of events) {
    const line = leagueElement("p", `${minute}분 · `);
    line.append(playerNameElement(scorer), ` 득점 (${scorer.team})`);
    if (assistant) line.append(" · 도움 ", playerNameElement(assistant));
    details.append(line);
  }

  const lineup = document.createElement("details");
  lineup.className = "match-lineup";
  lineup.append(leagueElement("summary", "선발·교체 명단 · 4-3-3"));
  const lineupTeams = document.createElement("div");
  lineupTeams.className = "lineup-teams";
  for (const { team, starters, substitutions } of lineups) {
    const column = document.createElement("div");
    column.append(leagueElement("strong", team), leagueElement("p", "선발", "lineup-label"));
    for (const position of Object.keys(formation)) {
      const line = leagueElement("p", `${positionNames[position]} · `);
      const players = starters.filter(player => player.position === position);
      players.forEach((player, index) => {
        if (index > 0) line.append(", ");
        line.append(playerNameElement(player));
        const change = substitutions.find(substitution => substitution.outgoing === player);
        if (change) line.append(` (${change.minute}분 교체 → `, playerNameElement(change.incoming), ")");
      });
      column.append(line);
    }
    column.append(leagueElement("p", "교체 기록", "lineup-label"));
    if (!substitutions.length) column.append(leagueElement("p", "교체 없음"));
    for (const { minute, outgoing, incoming } of substitutions) {
      const line = leagueElement("p", `${minute}분 · `);
      line.append(playerNameElement(outgoing), " 나감 → ", playerNameElement(incoming), " 투입");
      column.append(line);
    }
    lineupTeams.append(column);
  }
  lineup.append(lineupTeams);
  details.append(lineup);
  return details;
}

function renderAwards(awards) {
  const section = document.createElement("section");
  section.className = "player-awards";
  section.append(leagueElement("h3", "대회 개인상"));
  const mvp = leagueElement("p", "대회 MVP · ");
  mvp.append(playerNameElement(awards.mvp), ` (${awards.mvp.team})`);
  section.append(mvp);
  for (const [label, winners, field, unit] of [
    ["득점왕", awards.scorers, "goals", "골"], ["도움왕", awards.assistants, "assists", "도움"]
  ]) {
    const line = leagueElement("p", `${label} · `);
    winners.forEach((player, index) => {
      if (index > 0) line.append(", ");
      line.append(playerNameElement(player), ` (${player.team})`);
    });
    line.append(winners.length ? ` (${winners[0][field]}${unit})` : "해당 기록 없음");
    section.append(line);
  }
  const lineup = document.createElement("div");
  lineup.className = "best-xi";
  lineup.append(leagueElement("h4", "베스트 11 · 4-3-3"));
  for (const position of ["FW", "MF", "DF", "GK"]) {
    const row = document.createElement("div");
    row.append(leagueElement("h5", positionNames[position]));
    const list = document.createElement("ul");
    for (const player of awards.bestXI.filter(player => player.position === position)) {
      const item = document.createElement("li");
      item.append(playerNameElement(player, "strong"), leagueElement("small", player.team));
      list.append(item);
    }
    row.append(list);
    lineup.append(row);
  }
  section.append(lineup);
  return section;
}
