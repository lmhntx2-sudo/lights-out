// The career state machine. Everything the UI does goes through:
//   newGame(setup)  prompt(s)  advance(s)  choose(s, i)  pickOffer(s, i)
//   skipToDecision(s)  simToSeasonEnd(s)  retireNow(s)
//
// s.setup and s.log record the career for the global leaderboard: the setup it
// started from, then one entry per state-changing call ('a' advance, 'c2'
// choose 2, 'o0' pick offer 0, 'r' retire now). Replaying the log from the
// setup rebuilds the same career (see replay.js). Saves from before the log
// existed have no s.log, so nothing is recorded for them.
import { Rng, hashSeed } from '../core/rng.js';
import { START_YEAR, START_AGE, SINFO, SERIES, BACKGROUNDS, CONTENT_VERSION } from './constants.js';
import { TRACKS, CALENDARS } from '../data/tracks.js';
import { nation, flagOf } from '../data/nations.js';
import { LEGENDS } from '../data/legends.js';
import { ACADEMY_TEAMS, F1_TEAMS } from '../data/teams.js';
import { createWorld, makeAIDriver, teamsOf, seatsOf, nameOf, teammateOf, carTier, carRank } from './world.js';
import { createPlayer, growPlayer, overall, ovr, raceNumber } from './player.js';
import { driverCode } from '../data/names.js';
import { prepareRace, classify, pointsFor } from './race.js';
import { EVENTS, PROLOGUE, PROLOGUE_AGE, MACAU_RACE, KAITAK_RACE } from './events.js';
import { pickEvent, present, resolve } from './story.js';
import { checkAch, unlock } from './achievements.js';
import {
  newStand, addResult, tallyAI, standingsOrder, simSeriesSeason, offseasonAI, generateOffers,
  takeOffer, offseasonFill, teamDevelopment, slPoints, rivalNews, playerValue, wantF1,
} from './market.js';
import { pushFeed, story, legacyOf, contentVersion, sponsorKind, isLegend, car88On } from './helpers.js';
import { buildSummary, parentName, tierName } from './legacy.js';
import { checkDaily } from './daily.js';
import { ONE_SEASON, isOneSeason, seatRookie, daySetup } from './oneseason.js';
import { money, plural } from '../core/fmt.js';
import { t as tr, cat, natName, bgText, seriesName, trackName, trackShort, macauGreats } from '../i18n.js';

// "Australian Grand Prix" in F1, "Bahrain round" in the junior series, and
// special events always by their own name.
export function roundName(track, series) {
  return series === 'F1' || track.special || track.name.endsWith('round') ? trackName(track) : tr('{track} round', { track: trackShort(track) });
}

// Street, fast or technical: only ever used in words, never in the race maths.
export function kindName(kind) {
  if (kind === 'street') return tr('street circuit');
  if (kind === 'fast') return tr('high-speed circuit');
  return kind === 'technical' ? tr('technical circuit') : '';
}

// The team's target for the season, in words.
export function goalText(goal) {
  if (!goal) return '';
  if (goal.type === 'points') return tr('Score at least {n} points', { n: goal.n });
  return goal.n === 1 ? tr('Win the championship') : tr('Finish in the top {n}', { n: goal.n });
}

// ------------------------------------------------------------------ setup

export function newGame(setup) {
  // A second-generation career starts in the year the kid turns fifteen. Its
  // world, money and story differ; an ordinary setup has no legacy and none of this runs.
  const lg = setup.legacy || null;
  // A new career gets the current content version. Version 1 is stored as no
  // cv at all, so a replayed old career rebuilds exactly the setup it had.
  const saved = JSON.parse(JSON.stringify(setup));
  const cv = setup.cv ?? CONTENT_VERSION;
  if (cv > 1) saved.cv = cv;
  else delete saved.cv;
  const s = {
    v: 1,
    setup: saved,
    log: [],
    seed: setup.seed,
    rng: hashSeed(setup.seed),
    daily: setup.daily || null,
    stage: 'prologue',
    proStep: 0,
    year: lg ? lg.year : START_YEAR,
    raceIdx: 0,
    fn: 0,
    feed: [],
    flags: {},
    seen: {},
    ach: [],
    queue: [],
    pending: null,
    offers: null,
    champions: [],
    lastStand: {},
    season: null,
    retired: null,
  };
  const r = new Rng(s);
  createWorld(s, r);
  s.driver = createPlayer(setup, r);
  if (lg) {
    s.driver.money += lg.money;
    s.driver.fame += lg.fame;
  }
  s.drivers.P = { id: 'P', first: s.driver.first, last: s.driver.last, code: s.driver.code, nat: s.driver.nat, isPlayer: true };
  s.career = {
    series: 'F4', team: null, role: 'race', contract: null,
    sl: [], licensed: false, hist: [], f1Teams: [], rookieYear: null, rookieAge: null, dnfStreak: 0, firsts: {},
    tot: {
      F1: { starts: 0, wins: 0, podiums: 0, poles: 0, points: 0, fl: 0, dnf: 0, titles: 0 },
      junior: { starts: 0, wins: 0, podiums: 0, poles: 0, titles: 0 },
    },
  };
  if (setup.mode === ONE_SEASON) return startOneSeason(s, r);
  const rival = makeAIDriver(s, r, { series: 'F4', age: START_AGE, skill: overall(s.driver.stats) + r.range(-1, 3), pot: r.range(86, 96), nat: lg?.rival?.nat });
  // The kid of your parent's old rival, with the same surname and flag.
  if (lg?.rival) {
    rival.last = lg.rival.last;
    rival.code = driverCode(rival.last);
  }
  rival.rival = true;
  s.rivalId = rival.id;
  placeStart(s, r);
  s.acads = r.shuffle(ACADEMY_TEAMS).slice(0, 2);

  const n = nation(s.driver.nat);
  pushFeed(s, {
    k: 'chapter',
    year: s.year - 7,
    big: tr('Prologue'),
    title: tr('{name}, {adj} and eight years old', { name: s.driver.name, adj: n.adj, nation: natName(n) }),
    sub: lg
      ? tr('Child of {parent} ({tier}). Everyone at the kart track already knows your surname.', { parent: parentName(lg), tier: tierName(lg.tier) })
      : bgText(s.driver.bg, 'desc'),
  });
  if (isLegend(s)) story(s, tr('The rivals are quicker, the odds are shorter and the teams are harder to impress. This career goes on the Legend board.'), { title: tr('Legend difficulty'), tone: 'purple' });
  presentPrologue(s);
  return s;
}

// The daily season: no karting years and no junior ladder. The rookie is in a
// Formula 1 seat and the season is about to start (see oneseason.js).
function startOneSeason(s, r) {
  const t = seatRookie(s, r);
  const n = nation(s.driver.nat);
  s.stage = 'preseason';
  pushFeed(s, {
    k: 'chapter',
    year: s.year,
    big: tr('Daily season'),
    title: tr('{name}, {adj}, {age} and a rookie at {team}', { name: s.driver.name, adj: n.adj, nation: natName(n), age: s.driver.age, team: t.name }),
    sub: tr('One Formula 1 season. Everyone playing today has this seat, this grid and this luck. The calls are yours, and the most points wins the day.'),
    color: t.color,
  });
  return s;
}

// What today's daily season hands out, for the title screen: the team, how good
// the car is and how good the rookie is. Names and helmets change no dice.
export function dayBrief(date) {
  const day = daySetup(date);
  const s = newGame({ seed: day.seed, first: 'A', last: 'B', nat: day.nat, style: day.style, bg: day.bg, helmet: { c1: '#F2F2F2', c2: '#E8002D' }, number: 7, daily: null, mode: ONE_SEASON, day: date });
  const t = s.teams[s.career.team];
  return { ...day, team: t.name, short: t.short, color: t.color, accent: t.accent || '#FFFFFF', tier: carTier(s, t), ovr: ovr(s), rival: nameOf(s, s.rivalId), teammate: nameOf(s, teammateOf(s)) };
}

function placeStart(s, r) {
  const teams = teamsOf(s, 'F4').sort((a, b) => b.perf - a.perf);
  const band = { top: [0, 1], mid: [3, 5], midlow: [5, 7], low: [8, 10] }[BACKGROUNDS[s.driver.bg].seat];
  const t = teams[r.int(band[0], band[1])];
  const out = t.seats[1];
  s.drivers[out].out = true;
  s.drivers[out].team = null;
  t.seats[1] = 'P';
  s.career.team = t.id;

  const rt = teams.filter((x) => x.id !== t.id)[r.int(0, 3)];
  const bumped = rt.seats[0];
  s.drivers[bumped].out = true;
  s.drivers[bumped].team = null;
  rt.seats[0] = s.rivalId;
  s.drivers[s.rivalId].team = rt.id;
}

function presentPrologue(s) {
  const age = PROLOGUE_AGE[s.proStep];
  const c = { age, year: s.year - (START_AGE - age), rival: nameOf(s, s.rivalId), acads: s.acads };
  present(s, EVENTS[PROLOGUE[s.proStep]], c, 'prologue');
}

// ------------------------------------------------------------------ flow

export function prompt(s) {
  if (s.stage === 'retired') return { type: 'retired' };
  if (s.pending) {
    const e = s.feed.find((x) => x.n === s.pending.n);
    return { type: 'choice', n: s.pending.n, choices: e ? e.choices : [] };
  }
  switch (s.stage) {
    case 'prologue':
      return { type: 'continue', label: tr('Continue') };
    case 'preseason':
      return { type: 'continue', label: tr('Start the {year} season', { year: s.year }) };
    case 'race': {
      const se = s.season;
      const t = TRACKS[se.cal[se.round]];
      return { type: 'race', round: se.round + 1, of: se.cal.length, next: roundName(t, se.series), flag: flagOf(t.nat), kind: kindName(t.kind) };
    }
    case 'seasonEnd':
      return { type: 'continue', label: tr('Season review') };
    case 'offers':
      return { type: 'offers', offers: s.offers };
    default:
      return { type: 'continue', label: tr('Continue') };
  }
}

export function advance(s) {
  if (s.pending || s.stage === 'retired') return;
  s.log?.push('a');
  const r = new Rng(s);
  if (s.stage === 'prologue') presentPrologue(s);
  else if (s.stage === 'preseason') startSeason(s, r);
  else if (s.stage === 'race') runRound(s, r);
  else if (s.stage === 'seasonEnd') endSeason(s, r);
}

export function choose(s, i) {
  if (!s.pending) return;
  s.log?.push(`c${i}`);
  const r = new Rng(s);
  const p = s.pending;
  const after = resolve(s, r, i);
  if (after === 'race') finishRace(s, r);
  else if (after === 'macau') macauNext(s, r, p);
  else if (after === 'kaitak') kaiTakNext(s, r, p);
  else if (after === 'prologue') {
    s.proStep++;
    if (s.proStep < PROLOGUE.length) presentPrologue(s);
    else {
      s.stage = 'preseason';
      const t = s.teams[s.career.team];
      const bills = s.driver.academy
        ? tr('The {academy} is paying the bills.', { academy: s.teams[s.driver.academy].academy })
        : tr('You pay your own way: {money} in the bank.', { money: money(s.driver.money) });
      story(s, cat(tr("It's {year}. You're fifteen, and {team} have given you a seat in {series}.", { year: s.year, team: t.name, series: seriesName('F4') }), bills), { title: tr('Into the cars') });
    }
  }
  if (!s.pending && s.queue.length) {
    const q = s.queue.shift();
    present(s, EVENTS[q.id], q.c, q.after);
  }
}

// Pick the option an autopilot would: best odds, and on ties the calmer, later one.
export function autoPick(s) {
  if (!s.pending) return 0;
  if (s.pending.id === 'training') {
    const keys = ['sim', 'craft', 'fitness', 'wet', 'rest'];
    return Math.max(0, keys.indexOf(s.driver.training));
  }
  const e = s.feed.find((x) => x.n === s.pending.n);
  let best = 0;
  e.choices.forEach((c, i) => {
    if (c.chance >= e.choices[best].chance) best = i;
  });
  return best;
}

export function skipToDecision(s) {
  let guard = 0;
  do {
    advance(s);
  } while (!s.pending && s.stage === 'race' && ++guard < 60);
}

export function simToSeasonEnd(s) {
  let guard = 0;
  while (s.stage === 'race' && ++guard < 400) {
    if (s.pending) choose(s, autoPick(s));
    else advance(s);
  }
  if (s.pending && s.stage === 'race') choose(s, autoPick(s));
}

// ------------------------------------------------------------------ season

function contextBase(s, r) {
  const c = s.career;
  const t = s.teams[c.team];
  const tmId = c.role === 'race' ? teammateOf(s) : null;
  const cityTrack = TRACKS[r.pick(CALENDARS.F1)];
  const ctx = {
    year: s.year,
    series: c.series,
    seriesName: SINFO[c.series].name,
    team: t?.short || tr('the team'),
    teamId: t?.id,
    color: t?.color,
    eng: t?.engineer || tr('Your engineer'),
    rank: t ? carRank(s, t) : 0,
    ovr: ovr(s),
    city: cityTrack.place,
    cityId: cityTrack.id,
    contractYears: c.contract?.years ?? 0,
    academy: s.driver.academy ? s.teams[s.driver.academy].academy : null,
    tm: tmId ? { id: tmId, name: nameOf(s, tmId), last: s.drivers[tmId].last, ovr: Math.round(s.drivers[tmId].skill) } : null,
  };
  const rv = s.drivers[s.rivalId];
  if (rv && !rv.out) ctx.rival = { name: nameOf(s, rv.id), last: rv.last };
  if (s.season?.lastMe && s.season.series === c.series) ctx.prev = s.season.lastMe;
  if (c.series === 'F1') {
    const others = teamsOf(s, 'F1').filter((x) => x.id !== c.team).sort((a, b) => b.prestige - a.prestige);
    ctx.rumourTeam = others[0]?.name;
  }
  if (s.season && s.season.round >= 4 && c.role === 'race') {
    const pos = standingsOrder(s.season.stand).indexOf('P') + 1;
    ctx.struggling = pos > ctx.rank * 2 + 5;
  }
  if (c.series === 'F1' && c.role === 'race' && t) {
    const pv = playerValue(s);
    const suitors = teamsOf(s, 'F1').filter((x) => x.id !== t.id && x.perf > t.perf + 2 && pv >= wantF1(x));
    if (suitors.length) {
      const sut = suitors.sort((a, b) => b.perf - a.perf)[0];
      ctx.suitor = { id: sut.id, name: sut.name, short: sut.short };
    }
  }
  return ctx;
}

function startSeason(s, r) {
  const c = s.career;
  const series = c.series;
  const t = s.teams[c.team];
  const cal = CALENDARS[series].slice();
  const korea = series === 'F1' && koreaBack(s);
  if (korea) cal.splice(cal.indexOf('japan') + 1, 0, 'korea');
  const hongKong = series === 'F1' && hongKongOn(s);
  if (hongKong) cal.splice(cal.indexOf('singapore') + 1, 0, 'hongkong');
  const fuji = series === 'F1' && contentVersion(s) >= 6 && !isOneSeason(s) && !s.daily;
  if (fuji) cal.push('fuji');
  s.season = { year: s.year, series, cal, round: 0, stand: {}, tstand: {}, race: null, role: c.role, decider: false };
  for (const { id } of seatsOf(s, series)) s.season.stand[id] = newStand();
  for (const tm of teamsOf(s, series)) s.season.tstand[tm.id] = 0;
  delete s.flags.academyWarn;

  const tmId = c.role === 'race' ? teammateOf(s) : null;
  s.season.goal = c.role === 'race' ? seasonGoal(s, t, series) : null;
  const lastH = c.hist[c.hist.length - 1];
  const reigning = lastH && lastH.series === 'F1' && lastH.champion && c.role === 'race';
  pushFeed(s, {
    k: 'chapter',
    year: s.year,
    big: String(s.year),
    title: c.role === 'reserve' ? tr('Reserve driver, {team}', { team: t.name }) : tr('{series} with {team}', { series: seriesName(series), team: t.name }),
    sub: c.role === 'reserve'
      ? tr('No race seat. You test, you simulate, you wait for the phone to ring.')
      : cat(tr('Age {age}. Car rated {stars}.', { age: s.driver.age, stars: `${'★'.repeat(carTier(s, t))}${'☆'.repeat(5 - carTier(s, t))}` }), tmId && tr('Teammate: {name}.', { name: nameOf(s, tmId) })),
    goal: s.season.goal?.text || null,
    gs: s.season.goal ? { type: s.season.goal.type, n: s.season.goal.n } : null,
    color: t.color,
    car: c.role === 'race' ? { color: t.color, accent: t.accent || '#FFFFFF', number: raceNumber(s) } : null,
    series,
  });
  if (korea) mile(s, 'koreagp', flagOf('KR'), tr('The Korean Grand Prix is back'), tr('Formula 1 last raced in Korea in 2013, and the circuit at Yeongam has been quiet ever since. Then a Korean driver started a Grand Prix. This year the Korean Grand Prix is back on the calendar, the week after Suzuka, and every ticket sold out in nine minutes.'), 'purple');
  if (hongKong) mile(s, 'hkgp', flagOf('HK'), tr('Formula 1 comes to Hong Kong'), cat(tr('Your first Formula 1 calendar has the race Hong Kong waited decades for: a night race on the Central harbourfront, the week after Singapore, on the layout the fans voted for. Past the Ferris wheel, round the Convention Centre and back through Admiralty. The tickets sold out before the first Star Ferry of the morning reached Kowloon.'), s.driver.nat === 'HK' && tr('And for you, it is a home race.')), 'purple');

  if (fuji) mile(s, 'fujigp', '🗻', tr('Formula 1 comes to Mt Fuji'), cat(tr('The final round takes you to Lake Kawaguchi. Cross the bridge with snow-capped Fuji ahead and a championship still to settle.'), s.driver.nat === 'JP' && tr('And for you, it is a home race.')), 'purple');

  const ctx = contextBase(s, r);
  s.stage = 'race';
  if (isOneSeason(s)) {
    // Training pays off at the end of a season, and this career has only the one.
    if (tmId) s.queue.push({ id: 'teammate', c: ctx, after: null });
    s.queue.push({ id: 'car_launch', c: ctx, after: null });
    const q = s.queue.shift();
    present(s, EVENTS[q.id], q.c, q.after);
    return;
  }
  present(s, EVENTS.training, ctx, null);
  if (reigning) s.queue.push({ id: 'number_one', c: { ...ctx, number: s.driver.number }, after: null });
  if (tmId && s.flags.lastTm !== tmId) {
    s.queue.push({ id: 'teammate', c: ctx, after: null });
    s.flags.lastTm = tmId;
  }
  if (series === 'F1' && c.role === 'race') {
    s.queue.push({ id: 'car_launch', c: ctx, after: null });
    if (c.rookieYear == null && !s.seen.rookie_pranks) s.queue.push({ id: 'rookie_pranks', c: ctx, after: null });
    const lg = legacyOf(s);
    if (lg && !s.seen.legacy_number && s.driver.number !== lg.number) s.queue.push({ id: 'legacy_number', c: { ...ctx, number: s.driver.number }, after: null });
  }
}

// What the team expects this season, judged on the championship position or points.
function seasonGoal(s, t, series) {
  const rank = carRank(s, t);
  const f1 = series === 'F1';
  const goal = (type, n) => ({ type, n, text: goalText({ type, n }) });
  // A rookie in the daily season gets a target a good season can reach in any car.
  if (isOneSeason(s)) return goal('top', Math.max(3, Math.min(14, Math.round(rank * 1.5 + 1.5))));
  if (rank === 1) return goal('top', 1);
  if (rank <= 3) return goal('top', rank * 2);
  if (f1 && rank >= 9) return goal('points', 10);
  return goal('top', Math.min(14, rank * 2 + 1));
}

function goalMet(goal, pos, pts) {
  if (!goal) return null;
  if (goal.type === 'points') return pts >= goal.n;
  return pos > 0 && pos <= goal.n;
}

function titleCtx(s) {
  const se = s.season;
  const ord = standingsOrder(se.stand);
  const pi = ord.indexOf('P');
  if (pi < 0 || pi > 1 || ord.length < 2) return null;
  const opp = pi === 0 ? ord[1] : ord[0];
  const gap = Math.abs(se.stand.P.pts - se.stand[opp].pts);
  const left = se.cal.length - se.round;
  return { fight: gap <= 25 * left, lead: pi === 0, gap, opp: nameOf(s, opp) };
}

function raceCtx(s, race, track) {
  const se = s.season;
  const { order } = classify(race);
  const pi = order.findIndex((e) => e.id === 'P');
  const pe = order[pi];
  const person = (e) => e && { id: e.id, name: nameOf(s, e.id), last: s.drivers[e.id].last, code: s.drivers[e.id].code };
  const ahead = pi > 0 && !pe.dnf ? person(order[pi - 1]) : null;
  const behind = !pe.dnf && order[pi + 1] && !order[pi + 1].dnf ? person(order[pi + 1]) : null;
  const tmE = race.entries.find((e) => e.team === pe.team && e.id !== 'P');
  const team = s.teams[pe.team];
  const n = nation(s.driver.nat);
  const c = {
    series: se.series,
    f1: se.series === 'F1',
    track: track.short,
    gp: track.name,
    place: track.place,
    trackId: track.id,
    kind: track.kind,
    laps: track.laps,
    lap: Math.max(2, Math.round(track.laps * 0.72)),
    wet: race.wet,
    sc: race.sc,
    grid: pe.grid,
    pos: pi + 1,
    field: order.length,
    pdnf: pe.dnf,
    pdnfWhy: pe.dnfWhy,
    ahead,
    behind,
    team: team.short,
    color: team.color,
    eng: team.engineer,
    home: n.home.includes(track.id),
    adj: n.adj,
    round: se.round + 1,
    of: se.cal.length,
    last: se.round + 1 === se.cal.length,
    standin: race.mode === 'standin',
  };
  if (tmE) {
    c.tm = { id: tmE.id, name: nameOf(s, tmE.id), last: s.drivers[tmE.id].last, pos: order.indexOf(tmE) + 1 };
    c.tmAhead = ahead?.id === tmE.id;
    c.tmBehind = behind?.id === tmE.id;
  }
  const rv = race.entries.find((e) => e.id === s.rivalId);
  if (rv) {
    c.rival = { name: nameOf(s, rv.id), last: s.drivers[rv.id].last, directlyAhead: ahead?.id === rv.id, directlyBehind: behind?.id === rv.id };
  }
  if (c.last && race.mode === 'race') c.title = titleCtx(s);
  return c;
}

function pickRaceEvent(s, r, c) {
  if (c.series === 'F4' && s.career.tot.junior.starts === 0 && !s.seen.first_race) return EVENTS.first_race;
  if (c.series === 'F1' && s.career.tot.F1.starts === 0 && !s.seen.debut_f1) return EVENTS.debut_f1;
  if (c.last && c.title?.fight) {
    s.season.decider = true;
    return EVENTS.title_decider;
  }
  if (c.trackId === 'fuji' && !c.pdnf) return EVENTS.fuji_gp;
  if (c.pdnf) return r.next() < 0.6 ? pickEvent(s, r, 'race', c) : null;
  if (r.next() >= (c.f1 ? 0.42 : 0.32)) return null;
  return pickEvent(s, r, 'race', c);
}

function runRound(s, r) {
  const se = s.season;
  const track = TRACKS[se.cal[se.round]];
  if (track.id === 'fuji' && !s.flags.fujiArrival) {
    s.flags.fujiArrival = true;
    mile(s, 'fujiarrival', '🗻', tr('Fuji Grand Prix'), tr('Lake Kawaguchi'), 'purple');
  }
  const swap = {};
  let mode = 'race';
  let victim = null;
  if (s.career.role === 'reserve') {
    mode = 'watch';
    if (r.next() < 0.08 && !(s.driver.injured > 0)) {
      const own = s.teams[s.career.team].seats.filter(Boolean);
      const all = seatsOf(s, 'F1').map((x) => x.id);
      victim = r.next() < 0.5 && own.length ? r.pick(own) : r.pick(all);
      swap[victim] = 'P';
      mode = 'standin';
    }
  } else if (s.driver.injured > 0) {
    mode = 'injured';
    swap.P = s.reserveId;
  }
  const race = prepareRace(s, r, track, se.series, swap);
  race.mode = mode;
  race.victim = victim;
  se.race = race;
  if (mode === 'standin') {
    const vt = race.entries.find((e) => e.id === 'P');
    story(s, tr('{name} has food poisoning. {team} call you at midnight: you are racing in {track} tomorrow.', { name: nameOf(s, victim), team: s.teams[vt.team].name, track: trackShort(track) }), { title: tr('The phone rings'), tone: 'purple' });
  }
  if (mode === 'race' || mode === 'standin') {
    const c = raceCtx(s, race, track);
    const ev = pickRaceEvent(s, r, c);
    if (ev) {
      present(s, ev, c, 'race');
      return;
    }
  }
  finishRace(s, r);
}

function mile(s, key, icon, title, text, tone = 'green') {
  if (s.career.firsts[key]) return;
  s.career.firsts[key] = s.year;
  pushFeed(s, { k: 'mile', icon, title, text, tone });
}

// What your first sponsor does when you win a Grand Prix.
const SPONSOR_WIN = {
  doner: () => tr('Dönerland Express gives free kebabs to the whole town.'),
  hk: () => tr('Sun Keung Kee gives free iced lemon tea to the whole street.'),
  tw: () => tr('A-Ma Boba gives free pearl milk tea to the whole town.'),
  mo: () => tr('Ping Kee gives free pork chop buns to the whole of Taipa.'),
  jp: () => tr('Menya Hayate gives free ramen to the whole shopping street.'),
  kr: () => tr('Halmae Chicken gives free fried chicken to every flat in your old apartment block.'),
};

// Places that have never had a driver start a Grand Prix, in this world's past
// or the real one. China is not here: Zhou Guanyu started for the mainland in 2022.
const NEVER_RACED = ['HK', 'MO', 'TW', 'KR', 'SG', 'AE', 'SA'];

const FIRST_FROM = {
  HK: () => [tr('First from Hong Kong'), tr("No driver from Hong Kong had ever started a Formula 1 race. Now one has. Back home, the cha chaan teng by your old school has the race on every screen and nobody has touched their milk tea. Your group chat has nine hundred unread messages. Someone has hung a bedsheet from a footbridge in Mong Kok: 'Hong Kong finally has an F1 driver!'")],
  TW: () => [tr('First from Taiwan'), tr("No driver from Taiwan had ever started a Formula 1 race. Now one has. At a night market in Taichung someone has wheeled a TV out next to the fried chicken stall, and the crowd has blocked the whole lane. Your old karting coach at Penbay posts a single word, 'Finally.' By morning it has two hundred thousand likes.")],
  MO: () => [tr('First from Macau'), tr('No driver from Macau had ever started a Formula 1 race. Every November the best young drivers in the world come to race on your streets. This time one of yours went out into the world. Around Senado Square the race is on every phone, and the bakery next to your old school is handing out free egg tarts.')],
  KR: () => [tr('First from Korea'), tr('No driver from Korea had ever started a Formula 1 race. Now one has. In a PC bang in Seoul, sixty sim racers have stopped their own races to watch yours on the big screen. Your mum has phoned every relative you have, twice. Down in Yeongam, someone has unlocked the gates of the empty Grand Prix circuit and is walking up and down the grid.')],
};

// The first Grand Prix start by a driver from a country that has never had one.
// It needs no dice, so it only changes the feed, and only from content version 2.
function firstFromHome(s) {
  const nat = s.driver.nat;
  if (contentVersion(s) < 2 || !NEVER_RACED.includes(nat)) return;
  if (LEGENDS.some((l) => l.nat === nat)) return;
  if (Object.values(s.drivers).some((d) => !d.isPlayer && d.nat === nat && d.starts > 0)) return;
  const n = nation(nat);
  const [title, text] = FIRST_FROM[nat]?.() || [
    tr('The first {adj} in Formula 1', { adj: n.adj, nation: natName(n) }),
    tr('No {adj} driver had ever started a Formula 1 race. Now one has. Back home the race is on every screen, and people who had never watched a Grand Prix are suddenly experts on tyre strategy.', { adj: n.adj, nation: natName(n) }),
  ];
  mile(s, 'f1first', n.flag, title, text, 'purple');
}

// Places whose drivers have never won a Grand Prix, in this world's past or the real one.
const NEVER_WON = ['JP', 'KR', 'CN', 'HK', 'MO', 'TW', 'TH', 'IN', 'SG', 'AE', 'SA', 'DK'];

const FIRST_WIN = {
  JP: () => [tr("Japan's first Grand Prix winner"), tr('No Japanese driver had ever won a Formula 1 race. There were podiums that came so close, and decades of fans who kept coming to Suzuka anyway. Now it has happened. In Shibuya the giant screens over the crossing replay your last lap again and again, and for once nobody is crossing. Your old karting club has put your photo up by the gate, next to the little shrine.')],
  KR: () => [tr("Korea's first Grand Prix winner"), tr('No driver from Korea had ever won a Formula 1 race. Now one has. Every chicken place in Hongdae has the race on and nobody is going home. The news anchor cannot get through the headline without stopping. Your mum has given up answering the phone, because it will not stop ringing.')],
};

// The first Grand Prix win for a country that has never had one: no AI driver
// from there has won, and no parent did either. It needs no dice, but it adds to
// the feed and unlocks an achievement, so it only happens from content version 3.
function firstWinForHome(s) {
  const nat = s.driver.nat;
  if (contentVersion(s) < 3 || !NEVER_WON.includes(nat)) return;
  if (LEGENDS.some((l) => l.nat === nat && l.wins > 0) || legacyOf(s)?.wins > 0) return;
  if (Object.values(s.drivers).some((d) => !d.isPlayer && d.nat === nat && d.wins > 0)) return;
  const n = nation(nat);
  const [title, text] = FIRST_WIN[nat]?.() || [
    tr('The first {adj} Grand Prix winner', { adj: n.adj, nation: natName(n) }),
    tr('No {adj} driver had ever won a Formula 1 race. Now one has. Back home it is on every front page, and people who had never watched a Grand Prix are setting alarms for the next one.', { adj: n.adj, nation: natName(n) }),
  ];
  mile(s, 'f1natwin', n.flag, title, text, 'purple');
  unlock(s, 'history_maker');
}

// The Korean Grand Prix last ran in 2013. A Korean driver in Formula 1 brings it
// back, the week after Suzuka, from their second season on. It changes the
// calendar, so only from content version 3.
function koreaBack(s) {
  return contentVersion(s) >= 3 && s.driver.nat === 'KR' && s.career.tot.F1.starts > 0;
}

// The Hong Kong Grand Prix: an imaginary night race on the Central harbourfront,
// the layout fans voted for in November 2026. It is on every Formula 1 calendar,
// the week after Singapore, but it changes the calendar, so only from content
// version 4. Not in the daily season: everybody plays the same one each day, and a
// day started before version 4 has no Hong Kong round.
function hongKongOn(s) {
  return contentVersion(s) >= 4 && !isOneSeason(s);
}

function finishRace(s, r) {
  const se = s.season;
  const race = se.race;
  const track = TRACKS[race.trackId];
  const series = se.series;
  const { grid, order, fl } = classify(race);
  if (grid[0]) (se.stand[grid[0].id] ||= newStand()).pole++;
  order.forEach((e, i) => {
    addResult(se.stand, e.id, i, e);
    se.tstand[e.team] = (se.tstand[e.team] || 0) + pointsFor(i, e);
    if (series === 'F1') tallyAI(s, e, i);
  });
  s.raceIdx++;

  const pi = order.findIndex((e) => e.id === 'P');
  const d = s.driver;
  let me = null;
  let x = null;
  if (pi >= 0) {
    const pe = order[pi];
    const pos = pi + 1;
    const pts = pointsFor(pi, pe);
    const pole = grid[0].id === 'P';
    const isFl = fl === 'P' && !pe.dnf;
    const f1 = series === 'F1';
    const tot = f1 ? s.career.tot.F1 : s.career.tot.junior;
    tot.starts++;
    if (pole) tot.poles++;
    if (!pe.dnf && pos === 1) tot.wins++;
    if (!pe.dnf && pos <= 3) tot.podiums++;
    if (f1) {
      tot.points += pts;
      if (isFl) tot.fl++;
      if (pe.dnf) tot.dnf++;
      s.career.licensed = true;
      if (!s.career.rookieYear) {
        s.career.rookieYear = s.year;
        s.career.rookieAge = d.age;
      }
      if (!s.career.f1Teams.includes(pe.team)) s.career.f1Teams.push(pe.team);
    }
    s.career.dnfStreak = pe.dnf ? (s.career.dnfStreak || 0) + 1 : 0;
    if (f1 && s.career.contract) d.money += Math.round(s.career.contract.salary / se.cal.length);
    if (!pe.dnf && pos === 1) d.fame = Math.min(100, d.fame + (f1 ? 3 : 1));
    else if (!pe.dnf && pos <= 3 && f1) d.fame = Math.min(100, d.fame + 1);
    if (!pe.dnf && pos <= 3) d.teamRel = Math.min(100, d.teamRel + 1);
    if (pe.dnf && pe.dnfWhy !== 'mech') d.teamRel = Math.max(0, d.teamRel - 1);

    me = { pos, grid: pe.grid, dnf: pe.dnf, why: pe.dnfWhy, pts, pole, fl: isFl };
    se.lastMe = { pos, dnf: pe.dnf, track: track.short, trackId: track.id };
    // Display-only records for the results strip and the trophy room. They take
    // no dice and change nothing, so replays and the leaderboard are unaffected.
    (se.rounds ||= []).push({ t: track.id, p: pos, ...(pe.dnf ? { d: 1 } : {}), ...(pole ? { q: 1 } : {}) });
    if (!pe.dnf && pos === 1) (s.career.cups ||= []).push({ y: s.year, s: series, t: track.id });
    x = { series, pos, dnf: pe.dnf, grid: pe.grid, pole, fl: isFl, wet: race.wet, trackId: track.id, home: nation(d.nat).home.includes(track.id), standin: race.mode === 'standin', pts, team: pe.team };

    const at = { track: trackShort(track), gp: trackName(track), pos };
    if (f1) {
      if (tot.starts === 1) {
        mile(s, 'f1start', '🏎️', tr('Formula 1 driver'), tr('Race one done at {track}. Whatever happens now, you are one of only a few hundred people in history to start a Grand Prix.', at), 'purple');
        firstFromHome(s);
      }
      if (tot.starts === 100) mile(s, 'f1start100', '💯', tr('100 Grands Prix'), tr('Race one hundred, at {track}. The team gives you a cake shaped like your helmet. It tastes like fondant and pride.', at));
      if (tot.starts === 200) mile(s, 'f1start200', '🎂', tr('200 Grands Prix'), tr('Two hundred starts. The mechanics who were there for your first race are now in charge of the garage.'));
      if (tot.starts === 300) mile(s, 'f1start300', '🦾', tr('300 Grands Prix'), tr('Three hundred starts. You have now spent more time in a Formula 1 car than in your own kitchen.'), 'purple');
      if (pts > 0) mile(s, 'f1pts', '🔟', tr('First Formula 1 points'), tr('P{pos} at {track}. {pts} that nobody can ever take away.', { ...at, pts: plural(pts, 'point') }));
      if (!pe.dnf && pos <= 3) mile(s, 'f1pod', '🍾', tr('First Formula 1 podium'), tr('P{pos} at the {gp}. You spray champagne badly and get most of it in your own eye.', at));
      if (pole) mile(s, 'f1pole', '⏱️', tr('First pole position'), tr('Fastest of all on Saturday at {track}.', at), 'purple');
      if (!pe.dnf && pos === 1) {
        if (!s.career.firsts.f1win) s.nudge = 'first_win';
        const lg = legacyOf(s);
        const parent = lg && parentName(lg);
        const crowd = lg
          ? tr('{parent} is in the garage and, for once, has nothing to say.', { parent })
          : s.flags.remortgage ? tr('Your parents are in the garage, holding each other, crying.') : tr('The team carries you on their shoulders.');
        const kebab = s.flags.kebab && SPONSOR_WIN[sponsorKind(d.nat)]();
        mile(s, 'f1win', '🏁', tr('Grand Prix winner'), cat(tr('You win the {gp}.', at), crowd, kebab), 'purple');
        firstWinForHome(s);
        if (lg && tot.wins === lg.wins + 1) {
          const text = lg.wins ? tr('Win number {n}. That is one more Grand Prix than {parent} ever won.', { n: tot.wins, parent }) : tr('{parent} never won a Grand Prix. You just did.', { parent });
          mile(s, 'parentwins', '👪', tr('Out of the shadow'), text, 'purple');
        }
      }
    } else if (!pe.dnf && pos === 1) {
      mile(s, 'jrwin', '🥇', tr('First win in cars'), tr('You win at {track} in {series}. You scream so loudly on the radio your engineer has to take the headset off.', { ...at, series: seriesName(series) }));
    }

    if (pe.dnf && pe.dnfWhy === 'crash' && r.next() < 0.06) {
      d.injured = r.int(1, 3);
      story(s, tr('The crash at {track} was heavier than it looked. A fractured wrist: you will miss the next {races}.', { ...at, races: d.injured === 1 ? tr('race') : plural(d.injured, 'race') }), { title: tr('Injury'), tone: 'red' });
    }
  }
  if (race.mode === 'injured' || race.mode === 'watch') d.injured = Math.max(0, d.injured - 1);

  if (pi < 0) (se.rounds ||= []).push({ t: track.id, p: 0 });
  pushFeed(s, raceCard(s, race, track, grid, order, me));
  if (x) checkAch(s, 'race', x);

  if (series === 'F1') for (const t of teamsOf(s, 'F1')) t.perf = Math.round((t.perf + r.normal(0, 0.12)) * 100) / 100;
  se.race = null;
  se.round++;
  if (se.round >= se.cal.length) {
    s.stage = 'seasonEnd';
    return;
  }
  if (r.next() < (series === 'F1' ? 0.16 : 0.12)) {
    const c = contextBase(s, r);
    const ev = pickEvent(s, r, 'between', c);
    if (ev) present(s, ev, c, null);
  }
}

function raceCard(s, race, track, grid, order, me) {
  const se = s.season;
  const show = new Set(order.slice(0, 10).map((e) => e.id));
  if (order.some((e) => e.id === 'P')) show.add('P');
  if (order.some((e) => e.id === s.rivalId)) show.add(s.rivalId);
  const rows = order
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => show.has(e.id))
    .map(({ e, i }) => ({
      code: e.id === 'P' ? s.driver.code : s.drivers[e.id].code,
      name: nameOf(s, e.id),
      color: s.teams[e.team].color,
      grid: e.grid,
      pos: i + 1,
      dnf: e.dnf,
      me: e.id === 'P',
      rival: e.id === s.rivalId,
    }));
  const w = order[0];
  const ord = standingsOrder(se.stand);
  return {
    k: 'race',
    series: se.series,
    round: se.round + 1,
    of: se.cal.length,
    track: roundName(track, se.series),
    short: track.short,
    trackId: track.id,
    flag: flagOf(track.nat),
    wet: race.wet,
    // 八號風球 mode helped in this wet race (the #88 Hong Kong Edition).
    ...(race.wet && car88On(s, se.series) ? { rain88: true } : {}),
    sc: race.sc,
    mode: race.mode,
    me,
    winner: { name: nameOf(s, w.id), color: s.teams[w.team].color, me: w.id === 'P' },
    rows,
    champ: ord.includes('P') ? { pos: ord.indexOf('P') + 1, pts: se.stand.P.pts } : null,
  };
}

function endSeason(s, r) {
  const se = s.season;
  const series = se.series;
  const c = s.career;
  const d = s.driver;
  const order = standingsOrder(se.stand);
  s.lastStand = { [series]: order };
  for (const other of SERIES) if (other !== series) s.lastStand[other] = simSeriesSeason(s, r, other);

  const f1Champ = s.lastStand.F1[0];
  if (f1Champ && f1Champ !== 'P' && s.drivers[f1Champ]) s.drivers[f1Champ].titles++;
  const champTeam = Object.values(s.teams).find((t) => t.seats.includes(f1Champ));
  s.champions.push({ year: s.year, name: nameOf(s, f1Champ), team: champTeam?.name || '', me: f1Champ === 'P' });

  const pos = order.indexOf('P') + 1;
  const st = se.stand.P || newStand();
  const champion = pos === 1;
  const tmId = c.role === 'race' ? teammateOf(s) : null;
  const tmPos = tmId ? order.indexOf(tmId) + 1 : 0;
  const beatTm = !!(pos && tmPos && pos < tmPos);
  const team = s.teams[c.team];
  const goal = se.goal;
  const met = goalMet(goal, pos, st.pts);
  let goalBonus = 0;
  if (goal && met) {
    d.teamRel = Math.min(100, d.teamRel + 8);
    d.fame = Math.min(100, d.fame + 2);
    if (series === 'F1' && c.contract) goalBonus = Math.round(c.contract.salary * 0.15);
    d.money += goalBonus;
  } else if (goal) {
    d.teamRel = Math.max(0, d.teamRel - 10);
  }
  c.hist.push({
    year: s.year, series, team: c.team, teamName: team?.name, color: team?.color, role: c.role,
    pos, pts: st.pts, wins: st.w, podiums: st.pod, poles: st.pole, starts: st.starts, champion, beatTm,
    tm: tmId ? nameOf(s, tmId) : null, tmPos, goalMet: met,
  });
  if (champion) {
    if (series === 'F1') c.tot.F1.titles++;
    else c.tot.junior.titles++;
    d.fame = Math.min(100, d.fame + (series === 'F1' ? 15 : 5));
  }

  const sl = pos ? SINFO[series].sl[pos - 1] || 0 : 0;
  c.sl.push({ year: s.year, pts: sl });
  const slTotal = slPoints(s);
  let newLicence = false;
  if (!c.licensed && slTotal >= 40 && d.age >= 17) {
    c.licensed = true;
    newLicence = true;
    unlock(s, 'superlicence');
  }

  const info = SINFO[series];
  const prize = pos >= 1 && pos <= 3 ? info.prize[pos - 1] || 0 : 0;
  const sponsor = Math.round(info.sponsor * (d.fame / 100) ** 2 * nation(d.nat).market * (s.flags.agent ? 1.25 : 1));
  const family = series === 'F1' ? 0 : BACKGROUNDS[d.bg].yearly;
  d.money += prize + sponsor + family;

  const deltas = growPlayer(s, r);
  d.fame = Math.max(0, d.fame - 2);

  let academyNote = null;
  if (d.academy && series !== 'F1') {
    const warned = s.flags.academyWarn === s.year && pos > 3;
    const ruthless = d.academy === 'torque' && series !== 'F4' && pos > 6;
    if (warned || ruthless) {
      academyNote = tr('The {academy} has dropped you. From now on, you pay your own way.', { academy: s.teams[d.academy].academy });
      d.academy = null;
    }
  }
  if (c.contract) c.contract.years = Math.max(0, c.contract.years - 1);

  const top = order.slice(0, 5).map((id, i) => ({ pos: i + 1, name: nameOf(s, id), color: (Object.values(s.teams).find((t) => t.seats.includes(id)) || {}).color, pts: se.stand[id].pts, me: id === 'P' }));
  if (pos > 5) top.push({ pos, name: d.name, color: team?.color, pts: st.pts, me: true });
  pushFeed(s, {
    k: 'season', year: s.year, series, seriesName: info.name, role: c.role,
    pos, pts: st.pts, wins: st.w, podiums: st.pod, poles: st.pole, champion,
    top, deltas, sl, slTotal, newLicence, licensed: c.licensed,
    income: prize + sponsor + family, tm: tmId ? nameOf(s, tmId) : null, tmPos, beatTm,
    goal: goal?.text || null, gs: goal ? { type: goal.type, n: goal.n } : null, goalMet: met, goalBonus,
    car: champion && team ? { color: team.color, accent: team.accent || '#FFFFFF', number: raceNumber(s) } : null,
    rounds: se.rounds ? se.rounds.slice() : null,
    f1Champ: series !== 'F1' ? `${nameOf(s, f1Champ)}${champTeam ? ` (${champTeam.short})` : ''}` : null,
  });
  if (academyNote) story(s, academyNote, { title: tr('Dropped'), tone: 'red' });
  // A one-season career stops here: no winter, no contracts.
  if (isOneSeason(s)) return retire(s, ONE_SEASON);
  const lg = legacyOf(s);
  if (lg && champion && series === 'F1' && c.tot.F1.titles === lg.titles + 1) {
    const text = lg.titles ? tr('World title number {n}. Nobody in the family has won more.', { n: c.tot.F1.titles }) : tr('{parent} never won the world title. You just did.', { parent: parentName(lg) });
    mile(s, 'parenttitles', '👑', tr('A new family record'), text, 'purple');
  }

  checkAch(s, 'season', { series, pos, champion });
  if (champion && series === 'F1') {
    if (se.decider) unlock(s, 'decider');
    s.nudge = 'title';
  }
  checkDaily(s);

  const news = offseasonAI(s, r);
  if (news.length) pushFeed(s, { k: 'news', title: tr('Paddock news'), lines: news });

  s.offers = generateOffers(s, r);
  s.stage = 'offers';
  if (macauInvited(s, pos)) present(s, EVENTS.macau_invite, macauCtx(s), 'macau');
  if (kaiTakInvited(s)) present(s, EVENTS.kaitak_invite, kaiTakCtx(s), 'kaitak');
  if (r.next() < 0.55) {
    const ctx = { ...contextBase(s, r), champion };
    const ev = pickEvent(s, r, 'offseason', ctx);
    // With the Macau or Kai Tak invitation open, this one waits until after the race.
    if (ev && s.pending) s.queue.push({ id: ev.id, c: ctx, after: null });
    else if (ev) present(s, ev, ctx, null);
  }
}

// ------------------------------------------------------------------ Macau

// The Macau Grand Prix: a one-off Formula 3 race on the Guia Circuit in
// November, between the season and the contracts. It is worth no points and
// touches no standings, season record or career totals. Top 8 in Formula 3 get
// an invitation, and so does any driver from Macau, Hong Kong, China or Taiwan.
const MACAU_LOCALS = ['MO', 'HK', 'CN', 'TW'];

function macauInvited(s, pos) {
  if (contentVersion(s) < 2) return false;
  const local = MACAU_LOCALS.includes(s.driver.nat);
  return s.season.series === 'F3' && s.career.role === 'race' && !s.driver.injured && pos > 0 && (pos <= 8 || local);
}

// No dice here: the context for the Macau decisions.
function macauCtx(s) {
  const t = s.teams[s.career.team];
  return { year: s.year, series: 'F3', team: t.short, color: t.color, eng: t.engineer, nat: s.driver.nat, track: TRACKS.macau.short, trackId: 'macau', lap: 8 };
}

const myGrid = (race) => classify(race).grid.find((e) => e.id === 'P')?.grid ?? 0;

// Called after each Macau decision with the decision that was just made.
function macauNext(s, r, p) {
  const race = s.season.race;
  if (p.id === 'macau_invite') {
    if (s.flags.macau !== s.year) return;
    const fresh = prepareRace(s, r, TRACKS.macau, 'F3');
    fresh.mode = 'race';
    fresh.special = true;
    // The race-day risk at Macau is in your own decisions.
    const me = fresh.entries.find((e) => e.id === 'P');
    if (!me) return;
    me.dnf = false;
    me.dnfWhy = null;
    s.season.race = fresh;
    pushFeed(s, {
      k: 'chapter',
      year: s.year,
      big: trackShort(TRACKS.macau),
      title: tr('{gp}, November {year}', { gp: trackName(TRACKS.macau), year: s.year }),
      sub: tr('Guia Circuit. No points, no championship, just the most famous trophy in junior racing.'),
      color: p.c.color,
      series: 'F3',
    });
    present(s, EVENTS[MACAU_RACE[0]], p.c, 'macau');
    return;
  }
  const k = MACAU_RACE.indexOf(p.id);
  if (!race?.special || k < 0) return;
  if (k + 1 < MACAU_RACE.length) present(s, EVENTS[MACAU_RACE[k + 1]], { ...p.c, grid: myGrid(race) }, 'macau');
  else finishMacau(s, race);
}

function finishMacau(s, race) {
  const track = TRACKS.macau;
  const d = s.driver;
  const { grid, order, fl } = classify(race);
  s.season.race = null;
  const pi = order.findIndex((e) => e.id === 'P');
  const pe = order[pi];
  const pos = pi + 1;
  const won = !pe.dnf && pos === 1;
  const me = { pos, grid: pe.grid, dnf: pe.dnf, why: pe.dnfWhy, pts: 0, pole: grid[0].id === 'P', fl: fl === 'P' && !pe.dnf };
  // The usual result card, minus the championship.
  pushFeed(s, { ...raceCard(s, race, track, grid, order, me), round: null, of: null, champ: null, special: true });
  (s.career.macau ||= []).push({ year: s.year, pos, dnf: pe.dnf, grid: pe.grid });
  if (won) {
    d.fame = Math.min(100, d.fame + 4);
    const again = s.career.macau.filter((m) => !m.dnf && m.pos === 1).length > 1;
    if (again) story(s, tr('You win in Macau again. Only a handful of drivers in history have won it more than once.'), { title: tr('Macau, again'), tone: 'green' });
    else mile(s, 'macau', '🏮', tr('Macau winner'), tr('You win the {gp}. Your name goes on the list of winners, a few lines below {senna} and {schumacher}.', { gp: trackName(track), ...macauGreats() }), 'purple');
    s.flags.macau_win = s.year;
    unlock(s, 'macau_win');
  } else if (!pe.dnf && pos <= 3) {
    d.fame = Math.min(100, d.fame + 2);
  }
}

// ------------------------------------------------------------------ Kai Tak

// The secret race at Kai Tak: a one-off night race on the old airport runway in
// Hong Kong after the Formula 1 season. Like Macau it is worth no points and
// touches no standings, season record or career totals. Beating the game opens
// it: a world title opens it at once, and a player who has won a title or played
// a career that reached Formula 1 to the end starts every later career with it
// (setup.kaitak, see kaiTakUnlocked in helpers.js). Then every season in an F1
// race seat ends with an invitation. Only from content version 4.
function kaiTakInvited(s) {
  if (contentVersion(s) < 4) return false;
  const open = s.setup.kaitak === true || s.career.tot.F1.titles > 0;
  return open && s.season.series === 'F1' && s.career.role === 'race' && !s.driver.injured;
}

// No dice here: the context for the Kai Tak decisions.
function kaiTakCtx(s) {
  const t = s.teams[s.career.team];
  return { year: s.year, series: 'F1', team: t.short, color: t.color, eng: t.engineer, nat: s.driver.nat, track: TRACKS.kaitak.short, trackId: 'kaitak', lap: 25, again: !!s.career.kaitak?.length };
}

// Called after each Kai Tak decision with the decision that was just made.
function kaiTakNext(s, r, p) {
  const race = s.season.race;
  if (p.id === 'kaitak_invite') {
    if (s.flags.kaitak !== s.year) return;
    const fresh = prepareRace(s, r, TRACKS.kaitak, 'F1');
    fresh.mode = 'race';
    fresh.special = true;
    // As at Macau, the race-day risk is in your own decisions.
    const me = fresh.entries.find((e) => e.id === 'P');
    if (!me) return;
    me.dnf = false;
    me.dnfWhy = null;
    s.season.race = fresh;
    pushFeed(s, {
      k: 'chapter',
      year: s.year,
      big: trackShort(TRACKS.kaitak),
      title: tr('{gp}, December {year}', { gp: trackName(TRACKS.kaitak), year: s.year }),
      sub: tr('The old runway, after midnight. No points, no championship, no cameras.'),
      color: p.c.color,
      series: 'F1',
    });
    mile(s, 'kaitak', '🛬', tr('Kai Tak after dark'), tr('Kai Tak was Hong Kong’s airport until 1998, famous for the most frightening landing in the world: jumbo jets banking low over the rooftops of Kowloon City and lining up at the last moment with a runway that ran out into the harbour. The planes are long gone. The runway is still there, and once a year, after midnight, it belongs to Formula 1.'), 'purple');
    present(s, EVENTS[KAITAK_RACE[0]], p.c, 'kaitak');
    return;
  }
  const k = KAITAK_RACE.indexOf(p.id);
  if (!race?.special || k < 0) return;
  // A car that is out of the race has no more decisions to make.
  const out = race.entries.find((e) => e.id === 'P')?.dnf;
  if (k + 1 < KAITAK_RACE.length && !out) present(s, EVENTS[KAITAK_RACE[k + 1]], { ...p.c, grid: myGrid(race) }, 'kaitak');
  else finishKaiTak(s, race);
}

function finishKaiTak(s, race) {
  const track = TRACKS.kaitak;
  const d = s.driver;
  const { grid, order, fl } = classify(race);
  s.season.race = null;
  const pi = order.findIndex((e) => e.id === 'P');
  const pe = order[pi];
  const pos = pi + 1;
  const won = !pe.dnf && pos === 1;
  const me = { pos, grid: pe.grid, dnf: pe.dnf, why: pe.dnfWhy, pts: 0, pole: grid[0].id === 'P', fl: fl === 'P' && !pe.dnf };
  // The usual result card, minus the championship.
  pushFeed(s, { ...raceCard(s, race, track, grid, order, me), round: null, of: null, champ: null, special: true });
  (s.career.kaitak ||= []).push({ year: s.year, pos, dnf: pe.dnf, grid: pe.grid });
  if (won) {
    d.fame = Math.min(100, d.fame + 4);
    if (s.career.firsts.kaitakwin) story(s, tr('You win at Kai Tak again. The model jumbo jets are going to need a shelf of their own.'), { title: tr('Kai Tak, again'), tone: 'green' });
    else mile(s, 'kaitakwin', '🛬', tr('Cleared to land'), tr('You win the race at Kai Tak. There is no podium and no trophy, only a model jumbo jet painted in your colours and a crowd on the rooftops of Kowloon City that will not go home. In the paddock, nobody will admit the race ever happened.'), 'purple');
    s.flags.kaitak_win = s.year;
    unlock(s, 'kaitak_win');
  } else if (!pe.dnf && pos <= 3) {
    d.fame = Math.min(100, d.fame + 2);
  }
}

export function pickOffer(s, i) {
  if (s.pending || s.stage !== 'offers' || !s.offers?.[i]) return;
  s.log?.push(`o${i}`);
  const r = new Rng(s);
  const o = s.offers[i];
  if (o.kind === 'retire') return retire(s, 'retired');
  if (o.kind === 'endurance') {
    unlock(s, 'endurance');
    return retire(s, 'endurance');
  }
  const wasF1 = s.career.series === 'F1' && s.career.role === 'race';
  const prevTeam = s.career.team;
  takeOffer(s, o);
  const t = s.teams[s.career.team];
  if (o.kind === 'seat' && t.series === 'F1' && !wasF1 && !s.career.firsts.f1seat) {
    s.career.firsts.f1seat = s.year;
    const deal = tr('{team} sign you on a {years}-year deal worth {money} a year.', { team: t.name, years: o.years, money: money(o.salary) });
    const lg = legacyOf(s);
    const call = lg
      ? tr('You call {parent}, who manages to sound calm for about four seconds.', { parent: parentName(lg) })
      : s.flags.remortgage ? tr('You call your parents. Nobody can speak for a while.') : tr('You read the contract four times to make sure it is real.');
    pushFeed(s, { k: 'mile', icon: '📝', title: tr('You are a Formula 1 driver'), text: cat(deal, call), tone: 'purple' });
  } else if (o.kind === 'seat' && (prevTeam !== t.id || o.tag === 'renew')) {
    const cost = o.cost ? tr('The seat costs {money}.', { money: money(o.cost) }) : t.series !== 'F1' && s.driver.academy ? tr('The academy pays.') : '';
    const pay = t.series === 'F1' ? tr('{years}, {money} a year.', { years: plural(o.years, 'year'), money: money(o.salary) }) : '';
    const vars = { team: t.name, series: seriesName(t.series) };
    story(s, cat(o.tag === 'renew' ? tr('You re-sign with {team} in {series}.', vars) : tr('You sign for {team} in {series}.', vars), pay, cost), { title: tr('Contract') });
  } else if (o.kind === 'reserve') {
    story(s, tr('You join {team} as reserve driver. Good money for sitting still, terrible for the soul.', { team: t.name }), { title: tr('Contract') });
  }

  offseasonFill(s, r);
  // Regulation changes come on the same years of a career, whenever it starts.
  const shift = (legacyOf(s)?.year ?? START_YEAR) - START_YEAR;
  const reg = teamDevelopment(s, r, s.year + 1 - shift);
  const lines = [];
  const rn = rivalNews(s);
  if (rn) lines.push(rn);
  if (reg) lines.push(tr('New technical regulations arrive for {year}. Nobody knows who will be fast.', { year: s.year + 1 }));
  if (lines.length) pushFeed(s, { k: 'news', title: tr('Over the winter'), lines });

  s.year++;
  s.driver.age++;
  s.offers = null;
  s.stage = 'preseason';
}

function retire(s, how) {
  s.pending = null;
  s.queue = [];
  s.offers = null;
  s.stage = 'retired';
  checkAch(s, 'retire', {});
  checkDaily(s);
  s.retired = buildSummary(s, how);
  if (s.retired.day?.met) unlock(s, 'daily');
  kaiTakKey(s, how);
  pushFeed(s, { k: 'retire', ...s.retired });
}

// A career that beat the game (a world title, or Formula 1 and all the way to the
// end) opens Kai Tak for every career after it. Say so, once, if it was not open
// already. It needs no dice; only from content version 4.
function kaiTakKey(s, how) {
  const f1 = s.career.tot.F1;
  if (contentVersion(s) < 4 || how === ONE_SEASON || s.setup.kaitak || !f1.starts) return;
  if (f1.titles || s.career.kaitak?.length) mile(s, 'kaitakkey', '🛬', tr('Kai Tak is yours'), tr('From now on, every career you start gets the black envelope at the end of each Formula 1 season.'), 'purple');
  else mile(s, 'kaitakkey', '🤫', tr('A secret, unlocked'), tr('You reached Formula 1 and played your career to the end. Something is waiting in your next one: look out for a black envelope after a Formula 1 season.'), 'purple');
}

export function retireNow(s) {
  if (s.stage === 'retired') return;
  s.log?.push('r');
  // Stopping a daily season early banks the points scored so far.
  retire(s, isOneSeason(s) ? ONE_SEASON : 'retired');
}
