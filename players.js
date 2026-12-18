const formation = { GK: 1, DF: 4, MF: 3, FW: 3 };
const positionNames = { GK: "골키퍼", DF: "수비수", MF: "미드필더", FW: "공격수" };
const scoringWeights = { GK: 0, DF: 1, MF: 3, FW: 7 };
const assistWeights = { GK: 0, DF: 2, MF: 7, FW: 4 };
const hyesinStandouts = new Set(["조현우", "조유찬", "윤도영", "이승준", "눈보라", "유담혜", "문보민", "이강지", "성유빈", "송해인", "송해강"]);

function selectLineup(team) {
  const roster = recordedRosters[team] ?? {};
  return Object.entries(formation).flatMap(([position, count]) => {
    const names = roster[position] ?? [];
    const players = names.map(name => ({
      team, name, position, star: standoutPlayers.get(team)?.includes(name) || (team === hyesin && hyesinStandouts.has(name))
    }));
    const ordered = shuffled(players).sort((a, b) => Number(Boolean(b.star)) - Number(Boolean(a.star)));
    for (let index = names.length; index < count; index++) {
      ordered.push({
        team, name: `${positionNames[position]} ${index + 1}`, position, star: false, isSlot: true
      });
    }
    return ordered.slice(0, count);
  });
}

function pickPlayer(players, weights) {
  const chances = players.map(player => weights[player.position] * (player.star ? 1.8 : 1));
  let roll = Math.random() * chances.reduce((total, chance) => total + chance, 0);
  for (const [index, chance] of chances.entries()) {
    roll -= chance;
    if (roll < 0) return players[index];
  }
  return players.at(-1);
}

function recordPlayerStats(match) {
  if (match.playerStats) return;
  const lineups = [selectLineup(match.home), selectLineup(match.away)];
  const events = [];
  const performance = lineups.flat().map(player => ({
    ...player, goals: 0, assists: 0, cleanSheets: 0, impact: Math.random() * 1.5
  }));
  const entries = new Map(performance.map(record => [playerKey(record), record]));
  lineups.forEach((lineup, side) => {
    const conceded = match.score[1 - side];
    for (const player of lineup) {
      const record = entries.get(playerKey(player));
      if (player.position === "GK" || player.position === "DF") {
        record.cleanSheets = Number(conceded === 0);
        record.impact += 1.5 * record.cleanSheets;
      }
    }
    for (let index = 0; index < match.score[side]; index++) {
      const scorer = pickPlayer(lineup, scoringWeights);
      const assistant = Math.random() < 0.75
        ? pickPlayer(lineup.filter(player => player !== scorer), assistWeights)
        : null;
      events.push({ minute: 1 + Math.floor(Math.random() * 90), scorer, assistant });
      if (!scorer.isSlot) entries.get(playerKey(scorer)).goals++;
      if (assistant && !assistant.isSlot) entries.get(playerKey(assistant)).assists++;
    }
  });
  for (const record of performance) record.impact += 3 * record.goals + 2 * record.assists;
  const mvp = [...performance].sort((a, b) => b.impact - a.impact)[0];
  match.playerStats = { events: events.sort((a, b) => a.minute - b.minute), performance, mvp };
}

function playerKey(player) {
  return `${player.team}|${player.name}`;
}

function collectPlayerTotals(matches) {
  const players = new Map();
  for (const { playerStats } of matches) {
    for (const matchRecord of playerStats.performance) {
      const key = playerKey(matchRecord);
      const { team, name, position, goals, assists, cleanSheets } = matchRecord;
      const record = players.get(key) ?? { team, name, position, goals: 0, assists: 0, cleanSheets: 0, mvpCount: 0 };
      record.goals += goals;
      record.assists += assists;
      record.cleanSheets += cleanSheets;
      record.mvpCount += Number(key === playerKey(playerStats.mvp));
      players.set(key, record);
    }
  }
  return players;
}

function tournamentAwards(matches) {
  const entries = [...collectPlayerTotals(matches).values()];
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

function playerRankingTable(title, field, totals, latest) {
  const section = document.createElement("div");
  section.append(leagueElement("h4", title));
  const leaders = [...totals.values()]
    .filter(player => player[field] > 0)
    .sort((a, b) => b[field] - a[field] || a.name.localeCompare(b.name, "ko") || a.team.localeCompare(b.team, "ko"));
  if (!leaders.length) {
    section.append(leagueElement("p", "집계된 기록이 없어요.", "league-rules"));
    return section;
  }

  const table = createRankingTable(title, ["순위", "선수", "누적", "이번 라운드"]);
  const body = table.createTBody();
  let rank = 1;
  leaders.forEach((player, index) => {
    if (index > 0 && player[field] !== leaders[index - 1][field]) rank = index + 1;
    const change = latest.get(playerKey(player))?.[field] ?? 0;
    const row = body.insertRow();
    if (rank === 1) row.classList.add("player-ranking-leader");
    const name = document.createElement("td");
    name.append(leagueElement("strong", player.name), leagueElement("small", player.team));
    const recent = leagueElement("td", change > 0 ? `+${change}` : "–");
    if (change) recent.className = "player-ranking-gain";
    row.append(leagueElement("td", `${rank}위`), name, leagueElement("td", player[field]), recent);
  });
  const frame = document.createElement("div");
  frame.className = "ranking-scroll player-ranking-scroll";
  frame.tabIndex = 0;
  frame.setAttribute("role", "region");
  frame.setAttribute("aria-label", title);
  frame.append(table);
  section.append(frame);
  return section;
}

function renderPlayerRankings(roundLabel, matchRounds) {
  document.querySelector("#player-ranking-update").textContent = roundLabel;
  const totals = collectPlayerTotals(matchRounds.flat());
  const latest = collectPlayerTotals(matchRounds.at(-1) ?? []);
  document.querySelector("#player-ranking-tables").replaceChildren(
    playerRankingTable("득점 순위", "goals", totals, latest),
    playerRankingTable("도움 순위", "assists", totals, latest)
  );
}

function matchPlayerDetails(match, label = "선수 기록") {
  const details = document.createElement("details");
  details.className = "match-player-details";
  const { events, mvp } = match.playerStats;
  details.append(
    leagueElement("summary", label),
    leagueElement("p", `최우수 선수 · ${mvp.name} (${mvp.team})`)
  );
  if (!events.length) details.append(leagueElement("p", "득점 없음"));
  for (const { minute, scorer, assistant } of events) {
    const help = assistant ? ` · 도움 ${assistant.name}` : "";
    details.append(leagueElement("p", `${minute}분 · ${scorer.name} 득점 (${scorer.team})${help}`));
  }

  const lineup = document.createElement("details");
  lineup.className = "match-lineup";
  lineup.append(leagueElement("summary", "선발 명단 · 4-3-3"));
  const lineupTeams = document.createElement("div");
  lineupTeams.className = "lineup-teams";
  for (const team of [match.home, match.away]) {
    const column = document.createElement("div");
    column.append(leagueElement("strong", team));
    const players = match.playerStats.performance.filter(player => player.team === team);
    for (const position of Object.keys(formation)) {
      const names = players.filter(player => player.position === position).map(player => player.name).join(", ");
      column.append(leagueElement("p", `${positionNames[position]} · ${names}`));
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
  const name = player => `${player.name} (${player.team})`;
  section.append(leagueElement("p", `대회 MVP · ${name(awards.mvp)}`));
  for (const [label, winners, field, unit] of [
    ["득점왕", awards.scorers, "goals", "골"], ["도움왕", awards.assistants, "assists", "도움"]
  ]) {
    const winnersText = winners.map(player => name(player)).join(", ");
    section.append(leagueElement("p", winners.length
      ? `${label} · ${winnersText} (${winners[0][field]}${unit})`
      : `${label} · 해당 기록 없음`));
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
      item.append(leagueElement("strong", player.name), leagueElement("small", player.team));
      list.append(item);
    }
    row.append(list);
    lineup.append(row);
  }
  section.append(lineup);
  return section;
}
