const conferencePlayoffLabels = ["플레이오프 1라운드", "콘퍼런스 준결승", "콘퍼런스 결승", "리그 결승"];
const conferenceNames = ["동부", "서부"];
const easternPotSlots = [[0, 3, 4, 7], [1, 2, 5, 6], [1, 2, 5, 6], [1, 2, 5, 6]];

function createConferenceSeason(year) {
  const conferences = conferenceNames.map((name, index) => ({
    name,
    teams: pots.flatMap((pot, seed) => pot.filter((_, slot) => easternPotSlots[seed].includes(slot) === (index === 0)))
  }));
  const [east, west] = conferences;
  const [easternDays, westernDays] = conferences.map(({ teams }, index) => conferenceRoundRobin(teams, index));
  const matchdays = [];
  for (const [index, easternMatches] of easternDays.entries()) {
    matchdays.push([...easternMatches, ...westernDays[index]]);
    if ((index + 1) % 7 === 0) {
      const interconferenceRound = (index + 1) / 7 - 1;
      const offset = ((year - 1) % 4) * 4 + interconferenceRound;
      const eastHome = (interconferenceRound + Math.floor((year - 1) / 4)) % 2 === 0;
      matchdays.push(east.teams.map((team, slot) => {
        const opponent = west.teams[(slot + offset) % west.teams.length];
        const [home, away] = eastHome ? [team, opponent] : [opponent, team];
        return conferenceFixture(home, away, null, "동·서부 교류전");
      }));
    }
  }
  return { conferences, matchdays, playedMatchdays: 0, playoffSeeds: null, playoffRounds: [], midseasonTransfers: [] };
}

function conferenceRoundRobin(teams, conference) {
  const rotation = [...teams];
  const homeLegs = Array.from({ length: teams.length - 1 }, (_, round) => {
    const matches = Array.from({ length: teams.length / 2 }, (_, slot) => {
      const pair = [rotation[slot], rotation[rotation.length - 1 - slot]];
      if ((round + slot) % 2) pair.reverse();
      return conferenceFixture(pair[0], pair[1], conference, conferenceNames[conference]);
    });
    rotation.splice(1, 0, rotation.pop());
    return matches;
  });
  const awayLegs = homeLegs.map(matches => matches.map(({ home, away, archiveLabel }) =>
    conferenceFixture(away, home, conference, archiveLabel)
  ));
  return [...homeLegs, ...awayLegs];
}

function conferenceFixture(home, away, conference, archiveLabel) {
  return { home, away, conference, archiveLabel, score: null };
}

function compareConferenceRecords(a, b) {
  return b.points - a.points || b.difference - a.difference || b.scored - a.scored
    || b.wins - a.wins || a.team.localeCompare(b.team, "ko");
}

function conferenceStandings(state, conferenceIndex) {
  const records = collectTeamRecords({
    ranking: state.conferences.flatMap(({ teams }) => teams),
    matchRounds: state.matchdays.slice(0, state.playedMatchdays).map(matches => ({ matches }))
  });
  return state.conferences[conferenceIndex].teams.map(team => {
    const record = records.get(team);
    return { team, ...record, points: 3 * record.wins + record.draws };
  }).sort(compareConferenceRecords);
}

function conferenceTeamRating(team) {
  const { attack, defense } = lineupScoringRatings(team);
  const leagueAdjustment = team === hyesin ? -0.20 : 0;
  return 0.035 * (attack - 40) + 0.025 * (defense - 40)
    + 0.032 * previousSeasonStrength(team) + 5 * schoolPrestige(team) + leagueAdjustment;
}

function conferencePowerRankings(state, played = state.playedMatchdays) {
  const teams = state.conferences.flatMap(({ teams }) => teams);
  const ratings = new Map(teams.map(team => [team, conferenceTeamRating(team)]));
  const records = collectTeamRecords({
    ranking: teams,
    matchRounds: state.matchdays.slice(0, played).map(matches => ({ matches }))
  });
  const projectedPoints = new Map(teams.map(team => {
    const { wins, draws } = records.get(team);
    return [team, 3 * wins + draws];
  }));
  for (const matches of state.matchdays.slice(played)) {
    for (const { home, away } of matches) {
      const { homeWinChance, drawChance } = conferenceMatchChances(ratings.get(home), ratings.get(away));
      projectedPoints.set(home, projectedPoints.get(home) + 3 * (1 - drawChance) * homeWinChance + drawChance);
      projectedPoints.set(away, projectedPoints.get(away) + 3 * (1 - drawChance) * (1 - homeWinChance) + drawChance);
    }
  }
  const rankings = new Map();
  state.conferences.forEach(({ name, teams }) => {
    const powerOrder = [...teams].sort((a, b) => ratings.get(b) - ratings.get(a) || a.localeCompare(b, "ko"));
    const projectedOrder = teams.map(team => ({ team, ...records.get(team), points: projectedPoints.get(team) }))
      .sort(compareConferenceRecords).map(({ team }) => team);
    powerOrder.forEach((team, index) => {
      rankings.set(team, {
        rank: index + 1, rating: ratings.get(team), conference: name,
        projectedRank: projectedOrder.indexOf(team) + 1
      });
    });
  });
  return rankings;
}

function captureConferenceOpeningPower(state) {
  if (state.openingPower) return;
  const hasTransfers = state.midseasonTransfers?.some(({ transfers }) => transfers.length > 0);
  const round = hasTransfers ? state.playedMatchdays : 0;
  state.openingPower = {
    round,
    rankings: conferencePowerRankings(state, round)
  };
}

function conferenceMatchChances(homeRating, awayRating) {
  const edge = homeRating - awayRating + 0.18;
  const homeWinChance = limitWinChance(1 / (1 + Math.exp(-edge)));
  const drawChance = 0.27 - 0.3 * Math.abs(homeWinChance - 0.5);
  return { homeWinChance, drawChance };
}

function playConferenceMatch(match, playoff) {
  const { home, away } = match;
  const { homeWinChance, drawChance } = conferenceMatchChances(conferenceTeamRating(home), conferenceTeamRating(away));
  if (!playoff && Math.random() < drawChance) {
    const tiedGoals = goals(Math.min(...matchScoringRates(home, away)));
    match.score = [tiedGoals, tiedGoals];
  } else {
    const homeWins = Math.random() < homeWinChance;
    match.score = scoreForWinner(home, away, homeWins, playoff);
    if (playoff) {
      match.winner = homeWins ? home : away;
      if (match.score[0] === match.score[1]) match.decision = "승부차기 승리";
    }
  }
  recordPlayerStats(match);
}

function advanceConferenceMatchday(state) {
  const matches = state.matchdays[state.playedMatchdays];
  if (!matches) return null;
  for (const match of matches) playConferenceMatch(match, false);
  state.playedMatchdays++;
  runMidseasonTransferRound(state);
  if (state.playedMatchdays === state.matchdays.length) {
    state.playoffSeeds = state.conferences.map((_, index) =>
      conferenceStandings(state, index).slice(0, 6).map(({ team }) => team)
    );
  }
  return matches;
}

function nextConferencePlayoffPairs(state) {
  const round = state.playoffRounds.length;
  if (!state.playoffSeeds || round >= conferencePlayoffLabels.length) return [];
  if (round === 2) {
    const [east, west] = state.playoffSeeds.map((seeds, conference) => state.playoffRounds[1]
      .filter(match => match.conference === conference)
      .map(match => match.winner)
      .sort((a, b) => seeds.indexOf(a) - seeds.indexOf(b)));
    return [
      conferenceFixture(east[0], west[1], null, conferencePlayoffLabels[round]),
      conferenceFixture(west[0], east[1], null, conferencePlayoffLabels[round])
    ];
  }
  if (round === 3) {
    const standings = state.conferences.flatMap((_, index) => conferenceStandings(state, index));
    const finalists = new Set(state.playoffRounds[2].map(match => match.winner));
    const [home, away] = standings.filter(({ team }) => finalists.has(team)).sort(compareConferenceRecords);
    return [conferenceFixture(home.team, away.team, null, conferencePlayoffLabels[round])];
  }
  return state.playoffSeeds.flatMap((teams, conference) => {
    const [first, second, third, fourth, fifth, sixth] = teams;
    const fixture = (home, away) => conferenceFixture(home, away, conference, conferenceNames[conference]);
    if (round === 0) return [fixture(third, sixth), fixture(fourth, fifth)];
    const winners = state.playoffRounds[0]
      .filter(match => match.conference === conference).map(match => match.winner);
    return [fixture(first, winners[1]), fixture(second, winners[0])];
  });
}

function advanceConferencePlayoffs(state) {
  const matches = nextConferencePlayoffPairs(state);
  if (!matches.length) return null;
  for (const match of matches) playConferenceMatch(match, true);
  state.playoffRounds.push(matches);
  return matches;
}

function conferencePlayedRounds(state) {
  return [...state.matchdays.slice(0, state.playedMatchdays), ...state.playoffRounds];
}

function finishConferenceSeason(state) {
  if (state.playoffRounds.length !== conferencePlayoffLabels.length) return null;
  const [final] = state.playoffRounds.at(-1);
  const champion = final.winner;
  const runnerUp = final.home === champion ? final.away : final.home;
  const conferenceTables = state.conferences.map((_, index) => conferenceStandings(state, index));
  const ranking = conferenceTables.flat().sort(compareConferenceRecords).map(({ team }) => team);
  const finishes = new Map(ranking.map(team => [team, 0]));
  const roundFinishes = [0.5, 1, 2, 3];
  state.playoffRounds.forEach((matches, round) => {
    for (const { home, away } of matches) {
      finishes.set(home, roundFinishes[round]);
      finishes.set(away, roundFinishes[round]);
    }
  });
  finishes.set(champion, 4);
  const rounds = conferencePlayedRounds(state);
  const players = [...collectPlayerTotals(rounds.flat()).values()];
  const matchRounds = labelMatchRounds(rounds, state.matchdays.length);
  return {
    mode: "league", champion, runnerUp, awards: tournamentAwards(players), players, matchRounds, ranking, finishes,
    conferenceStandings: conferenceTables, midseasonTransfers: state.midseasonTransfers ?? [],
    midseasonBudgetBalances: state.midseasonBudgets
  };
}
