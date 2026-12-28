function renderSquads() {
  const teamSelect = document.querySelector("#squad-team");
  const roster = document.querySelector("#squad-roster");
  const list = document.querySelector("#squad-list");
  const profile = document.querySelector("#squad-profile");
  const teams = [...allTeams].sort((a, b) => a.localeCompare(b, "ko"));
  teamSelect.replaceChildren(...teams.map(team => leagueElement("option", team)));
  teamSelect.value = progress.squadTeam ?? coachTeam;
  list.hidden = false;
  profile.hidden = true;
  profile.replaceChildren();

  function openProfile(player, trigger) {
    const scroll = window.scrollY;
    const back = leagueElement("button", "← 선수단으로", "squad-profile-back");
    back.type = "button";
    back.addEventListener("click", () => {
      profile.hidden = true;
      list.hidden = false;
      window.scrollTo(0, scroll);
      trigger.focus({ preventScroll: true });
    });
    const name = leagueElement("h3", "");
    name.append(playerNameElement(player));
    name.id = "squad-player-name";
    name.tabIndex = -1;
    const bio = leagueElement("p", "", "league-rules squad-bio");
    bio.append(
      leagueElement("span", player.team),
      leagueElement("span", positionNames[player.position]),
      leagueElement("strong", `능력치 ${playerAbility(player)}`)
    );
    const { current, career, transfers } = getPlayerProfile(player);
    profile.replaceChildren(back, name, bio, buildSquadStats(current, career, player.position), buildSquadTransfers(transfers));
    list.hidden = true;
    profile.hidden = false;
    window.scrollTo(0, 0);
    name.focus({ preventScroll: true });
  }

  function showRoster() {
    const team = teamSelect.value;
    progress.squadTeam = team;
    const groups = Object.entries(formation).map(([position, slots]) => {
      const section = leagueElement("section", "", "squad-position");
      const title = leagueElement("h3", positionNames[position]);
      const members = document.createElement("ul");
      const players = getPositionPlayers(team, position).sort((a, b) => playerAbility(b) - playerAbility(a));
      for (const player of players) {
        const item = document.createElement("li");
        const button = leagueElement("button", "", "squad-member");
        button.type = "button";
        button.setAttribute("aria-label", player.name);
        button.append(playerNameElement(player), leagueElement("small", `${playerAbility(player)} →`));
        button.addEventListener("click", () => openProfile(player, button));
        item.append(button);
        members.append(item);
      }
      for (let index = players.length; index < slots; index++) {
        members.append(leagueElement("li", `${positionNames[position]} ${index + 1}`, "squad-vacancy"));
      }
      section.append(title, members);
      return section;
    });
    roster.replaceChildren(...groups);
  }

  teamSelect.onchange = showRoster;
  showRoster();
}

function buildSquadStats(current, career, position) {
  const table = leagueElement("table", "", "squad-stats");
  table.setAttribute("aria-label", "선수 출전 기록");
  const head = table.createTHead().insertRow();
  for (const label of ["기록", `${progress.season}년차`, "통산"]) {
    const cell = leagueElement("th", label);
    cell.scope = "col";
    head.append(cell);
  }
  const body = table.createTBody();
  const goalkeeperStats = position === "GK" ? [["실점", "conceded"], ["클린시트", "cleanSheets"]] : [];
  for (const [label, key] of [
    ["출전 경기", "played"], ["득점", "goals"], ["도움", "assists"],
    ...goalkeeperStats,
    ["출전 시간(분)", "minutes"], ["경기 MVP", "mvpCount"], ["평균 평점", "rating"]
  ]) {
    const row = body.insertRow();
    const title = leagueElement("th", label);
    title.scope = "row";
    row.append(title);
    for (const stats of [current, career]) {
      const value = key === "rating" ? stats.rating?.toFixed(2) ?? "—" : stats[key].toLocaleString("ko-KR");
      row.append(leagueElement("td", value));
    }
  }
  return table;
}

function buildSquadTransfers(transfers) {
  const history = leagueElement("div", "", "transfer-history");
  history.append(leagueElement("h4", "이적 기록"));
  if (!transfers.length) {
    history.append(leagueElement("p", "이적 기록이 없어요.", "league-rules"));
    return history;
  }
  const list = leagueElement("ul", "", "transfer-list");
  for (const { season, source, target, pending } of transfers) {
    const item = document.createElement("li");
    const time = leagueElement("div", "", "squad-transfer-time");
    time.append(leagueElement("strong", `${season}년차 대회 종료 후`));
    if (pending) time.append(leagueElement("small", `${season + 1}년차 합류 예정`));
    const schools = leagueElement("div", "", "transfer-schools");
    schools.append(leagueElement("span", source), leagueElement("span", "→"), leagueElement("strong", target));
    item.append(time, schools);
    list.append(item);
  }
  history.append(list);
  return history;
}
