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
    const stats = getPlayerProfile(player);
    profile.replaceChildren(back, name, bio, buildSquadSeasonStats(stats, player.position),
      buildSquadHonors(stats.honors), buildSquadTransfers(stats.transfers));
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

function buildSquadSeasonStats({ current, career, previousSeasons }, position) {
  if (!previousSeasons.length) return buildSquadStats(current, career, position);

  const section = document.createElement("div");
  const controls = leagueElement("div", "", "league-controls");
  const label = leagueElement("label", "지난 시즌");
  const selector = document.createElement("select");
  selector.id = label.htmlFor = "squad-stats-season";
  selector.setAttribute("aria-controls", "squad-season-stats");
  selector.append(...previousSeasons.map(({ season }) => leagueElement("option", `${season}년차`)));
  controls.append(label, selector);

  const stats = document.createElement("div");
  stats.id = "squad-season-stats";
  function showSeason() {
    const previous = previousSeasons[selector.selectedIndex];
    stats.replaceChildren(buildSquadStats(current, career, position, previous));
  }
  selector.addEventListener("change", showSeason);
  showSeason();
  section.append(controls, stats);
  return section;
}

function buildSquadStats(current, career, position, previous) {
  const table = leagueElement("table", "", "squad-stats");
  table.setAttribute("aria-label", "선수 출전 기록");
  const head = table.createTHead().insertRow();
  for (const label of ["기록", `${progress.season}년차`, "통산"]) {
    const cell = leagueElement("th", label);
    cell.scope = "col";
    head.append(cell);
  }
  const records = [current, career];
  if (previous) {
    const season = leagueElement("th", `${previous.season}년차`);
    season.scope = "col";
    season.append(leagueElement("small", previous.team));
    head.append(season);
    records.push(previous.stats);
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
    for (const stats of records) {
      const value = key === "rating" ? stats.rating?.toFixed(2) ?? "—" : stats[key].toLocaleString("ko-KR");
      row.append(leagueElement("td", value));
    }
  }
  return table;
}

function buildSquadHonors(honors) {
  const section = leagueElement("section", "", "squad-honors");
  const heading = leagueElement("h4", "수상 경력");
  heading.id = "squad-honors-title";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  if (!honors.length) {
    section.append(leagueElement("p", "아직 수상 기록이 없어요.", "league-rules"));
    return section;
  }
  const seasons = leagueElement("ul", "", "squad-honor-seasons");
  for (const { season, competition, awards } of honors) {
    const item = document.createElement("li");
    const list = leagueElement("ul", "", "squad-honor-list");
    for (const { label, team, detail } of awards) {
      const row = document.createElement("li");
      row.append(leagueElement("strong", detail ? `${label} · ${detail}` : label), leagueElement("span", team));
      list.append(row);
    }
    item.append(leagueElement("h5", `${season}년차 · ${competition}`), list);
    seasons.append(item);
  }
  section.append(seasons);
  return section;
}

function buildSquadTransfers(transfers) {
  const history = leagueElement("div", "", "transfer-history");
  history.append(leagueElement("h4", "이적 기록"));
  if (!transfers.length) {
    history.append(leagueElement("p", "이적 기록이 없어요.", "league-rules"));
    return history;
  }
  const list = leagueElement("ul", "", "transfer-list");
  for (const { season, round, source, target, pending } of transfers) {
    const item = document.createElement("li");
    const time = leagueElement("div", "", "squad-transfer-time");
    time.append(leagueElement("strong", `${season}년차 ${round ? `${round}라운드` : "대회"} 종료 후`));
    if (pending) time.append(leagueElement("small", `${season + 1}년차 합류 예정`));
    const schools = leagueElement("div", "", "transfer-schools");
    schools.append(leagueElement("span", source), leagueElement("span", "→"), leagueElement("strong", target));
    item.append(time, schools);
    list.append(item);
  }
  history.append(list);
  return history;
}
