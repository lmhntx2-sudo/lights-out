// The secret race at Kai Tak: a night race on the old airport runway in Hong Kong,
// option C in the fans' vote in November 2026. It is the reward for beating the
// game: a world title opens it in that career, and a player who has won a title
// or played a career that reached Formula 1 to the end starts every later career
// with it (setup.kaitak). Then every F1 season in a race seat ends with an
// invitation. It counts for no championship, and only from content version 4.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, prompt, advance, choose, pickOffer, autoPick, retireNow } from '../js/engine/game.js';
import { replayCareer, validateSetup, ReplayError } from '../js/engine/replay.js';
import { kaiTakUnlocked } from '../js/engine/helpers.js';
import { pickCutscene, snapshot, SCENES } from '../js/ui/cutscene-pick.js';
import { ACH_BY_ID, achWords } from '../js/engine/achievements.js';
import { TRACKS, CALENDARS } from '../js/data/tracks.js';
import { CIRCUITS } from '../js/data/circuits.js';
import { isNight } from '../js/ui/circuit.js';
import { setLang } from '../js/i18n.js';

afterEach(() => setLang('en'));

const setup = (seed, nat = 'GB', extra = {}) => ({
  seed, first: 'Test', last: 'Driver', nat, style: 'fighter', bg: 'prodigy', helmet: { c1: '#F2F2F2', c2: '#E8002D' }, number: 44, ...extra,
});
const OPEN = { kaitak: true };

function bestOffer(s, offers) {
  const ok = offers.map((o, i) => ({ o, i })).filter(({ o }) => (o.kind === 'seat' || o.kind === 'stay' || o.kind === 'reserve') && !(o.cost && o.cost > s.driver.money));
  const rank = (o) => (o.series === 'F1' ? 100 : 0) + ({ F2: 30, F3: 20, F4: 10 }[o.series] || 0) + (o.kind === 'reserve' ? -50 : 0) + (o.tier || 0) * 2;
  ok.sort((a, b) => rank(b.o) - rank(a.o));
  return !ok.length || s.driver.age >= 37 ? offers.length - 1 : ok[0].i;
}

// One call at a time, like the buttons, noting the feed entries and the cutscene
// each press would show (the feed itself only keeps the last 260 entries).
// `until(s)` stops early; `pick(s, p)` makes the decisions.
function play(s, { until, pick } = {}) {
  const cuts = [];
  const log = [];
  for (let k = 0; k < 30000 && s.stage !== 'retired'; k++) {
    if (until?.(s)) break;
    press(s, cuts, () => {
      const p = prompt(s);
      if (p.type === 'choice') choose(s, pick ? pick(s, p) : s.fn % 3 === 0 ? autoPick(s) : s.fn % p.choices.length);
      else if (p.type === 'offers') pickOffer(s, bestOffer(s, p.offers));
      else advance(s);
    }, log);
  }
  return { s, cuts, log };
}

function press(s, cuts, fn, log = []) {
  const before = snapshot(s);
  const lastN = s.fn;
  const pendN = s.pending?.n;
  const pendId = s.pending?.id || null;
  fn();
  const fresh = s.feed.filter((e) => e.n > lastN);
  log.push(...fresh);
  const cut = pickCutscene(s, before, fresh, pendN ? s.feed.find((e) => e.n === pendN) : null, { pendId, nowPending: s.pending?.id || null });
  if (cut) cuts.push({ ...cut, year: s.year });
}

const atInvite = (s) => s.pending?.id === 'kaitak_invite';
const RACE = ['kaitak_quali', 'kaitak_start', 'kaitak_checkerboard'];

function standings(s) {
  const ai = Object.values(s.drivers).map((d) => [d.id, d.starts, d.wins, d.podiums, d.titles]);
  const { stand, tstand, cal, round, series } = s.season;
  return JSON.stringify({ stand, tstand, cal, round, series, last: s.lastStand, hist: s.career.hist, tot: s.career.tot, sl: s.career.sl, raceIdx: s.raceIdx, champions: s.champions, ai });
}

// The first career, of a few with Kai Tak open from the start, that gets as far as an invitation.
function invited(prefix, nat = 'GB') {
  for (let i = 0; i < 12; i++) {
    const { s, cuts } = play(newGame(setup(`${prefix}-${i}`, nat, OPEN)), { until: atInvite });
    if (atInvite(s)) return { s, cuts };
  }
  return { s: null, cuts: [] };
}

test('the black envelope cutscene plays before the choice, and the runway still plays when you go', () => {
  let found = null;
  for (let i = 0; i < 12 && !found; i++) {
    const run = play(newGame(setup(`env-cut-${i}`, 'HK', OPEN)), { until: atInvite });
    const env = run.cuts.filter((c) => c.scene === 'envelope');
    if (atInvite(run.s) && env.length === 1) found = run;
  }
  assert.ok(found, 'a season ended on the invitation without a bigger scene taking its place');
  assert.equal(found.cuts.filter((c) => c.scene === 'envelope')[0].title, 'A black envelope');
  assert.equal(found.cuts.filter((c) => c.scene === 'envelope')[0].sub, "'Kai Tak. Midnight.'");
  assert.equal(found.s.pending.id, 'kaitak_invite', 'the choice is still open');
  const cuts = [];
  press(found.s, cuts, () => choose(found.s, 0));
  assert.equal(cuts.length, 1);
  assert.equal(cuts[0].scene, 'kaitak');
  assert.equal(cuts[0].title, 'Kai Tak after dark');
});

test('with Kai Tak open, the envelope comes after an F1 season, and the race changes no standings', () => {
  const { s } = invited('kaitak');
  assert.ok(s, 'a career got an invitation');
  assert.equal(s.stage, 'offers');
  assert.equal(s.season.series, 'F1');
  assert.equal(s.career.role, 'race');
  const before = standings(s);
  const offers = JSON.stringify(s.offers);
  const cuts = [];
  press(s, cuts, () => choose(s, 0));
  assert.equal(s.pending?.id, 'kaitak_quali');
  // The first time, the secret is revealed: a milestone and the runway at night.
  assert.equal(s.career.firsts.kaitak, s.year);
  assert.equal(s.feed.filter((e) => e.k === 'mile' && e.title === 'Kai Tak after dark').length, 1);
  assert.equal(cuts.length, 1, 'a scene for the reveal');
  assert.equal(cuts[0].scene, 'kaitak');
  assert.equal(cuts[0].title, 'Kai Tak after dark');
  assert.equal(cuts[0].sub, 'Kai Tak Midnight Run');
  const ids = [];
  while (s.pending?.id.startsWith('kaitak_')) {
    ids.push(s.pending.id);
    choose(s, autoPick(s));
  }
  assert.deepEqual(ids, RACE);
  const card = s.feed.filter((e) => e.k === 'race').pop();
  assert.equal(card.trackId, 'kaitak');
  assert.equal(card.special, true);
  assert.equal(card.champ, null, 'no championship line');
  assert.equal(card.me.pts, 0, 'no points');
  assert.equal(card.track, 'Kai Tak Midnight Run');
  assert.equal(card.flag, '🇭🇰');
  assert.equal(standings(s), before, 'standings, season record, career totals and AI records are untouched');
  assert.equal(JSON.stringify(s.offers), offers, 'the contract offers are the same');
  assert.equal(s.season.race, null);
  assert.equal(s.career.kaitak.length, 1);
  assert.equal(s.career.kaitak[0].year, s.year);
  if (card.me.pos === 1 && !card.me.dnf) assert.ok(s.ach.includes('kaitak_win'));
  // And the career goes on.
  play(s);
  assert.equal(s.stage, 'retired');
  const r = replayCareer(JSON.parse(JSON.stringify(s.setup)), s.log);
  assert.equal(r.retired.score, s.retired.score, 'the server replays a career with Kai Tak in it');
  assert.equal(r.rng, s.rng);
  assert.equal(r.career.kaitak.length, s.career.kaitak.length);
});

test('a crash at the start ends the race there: no last-lap decision for a car that is out', () => {
  let crashed = 0;
  for (let i = 0; i < 12 && crashed < 2; i++) {
    const { s } = play(newGame(setup(`kaitak-crash-${i}`, 'GB', OPEN)), { until: atInvite });
    if (!atInvite(s)) continue;
    choose(s, 0);
    choose(s, 2);
    assert.equal(s.pending?.id, 'kaitak_start');
    const n = s.pending.n;
    // Brake later than anybody: a DNF when it goes wrong.
    choose(s, 1);
    if (s.feed.find((e) => e.n === n).ok) continue;
    crashed++;
    assert.ok(!s.pending?.id?.startsWith('kaitak_'), 'no Checkerboard Turn after a crash');
    const card = s.feed.filter((e) => e.k === 'race').pop();
    assert.equal(card.trackId, 'kaitak');
    assert.equal(card.me.dnf, true);
    assert.equal(s.career.kaitak.length, 1);
  }
  assert.ok(crashed > 0, 'a late-braking attempt went wrong in one of the careers');
});

test('saying no runs no race', () => {
  const { s } = invited('kaitak');
  const fn = s.fn;
  choose(s, 1);
  assert.ok(!s.pending?.id?.startsWith('kaitak_'));
  assert.ok(!s.career.kaitak);
  assert.ok(!s.career.firsts.kaitak, 'the secret stays a secret');
  assert.ok(!s.feed.some((e) => e.n > fn && e.k === 'race'));
});

test('invitations go to race seats in careers with Kai Tak open, and to world champions, from version 4 only', () => {
  const tally = { f1: 0, invited: 0, notInvited: 0, champion: 0 };
  const runs = [['GB', 4, true], ['HK', 4, true], ['JP', 4, true], ['BR', 4, false], ['IT', 4, false], ['KR', 4, false], ['FR', 4, false], ['GB', 3, false], ['NL', 3, false]];
  for (const [i, [nat, cv, open]] of runs.entries()) {
    const s = newGame(setup(`kaitak-invite-${i}`, nat, { cv, ...(open ? OPEN : {}) }));
    for (let k = 0; k < 30000 && s.stage !== 'retired'; k++) {
      const p = prompt(s);
      const review = s.stage === 'seasonEnd' && !s.pending;
      if (p.type === 'choice') choose(s, atInvite(s) ? s.year % 2 : s.fn % 3 === 0 ? autoPick(s) : s.fn % p.choices.length);
      else if (p.type === 'offers') pickOffer(s, bestOffer(s, p.offers));
      else advance(s);
      if (!review) continue;
      // Straight after the season review: the invitation, if any, is the open decision.
      const h = s.career.hist[s.career.hist.length - 1];
      const got = atInvite(s);
      if (h.series !== 'F1') {
        assert.ok(!got, `${nat} v${cv} invited from ${h.series}`);
        continue;
      }
      tally.f1++;
      const champ = s.career.tot.F1.titles > 0;
      const want = cv >= 4 && (open || champ) && h.role === 'race' && !s.driver.injured;
      assert.equal(got, want, `${nat} v${cv} ${h.year}: open ${open}, ${s.career.tot.F1.titles} titles, ${h.role}`);
      tally[got ? 'invited' : 'notInvited']++;
      if (got && !open) tally.champion++;
    }
    if (cv < 4) assert.ok(!s.career.kaitak && !s.career.firsts.kaitak, `${nat} v${cv}: never at Kai Tak`);
    const r = replayCareer(JSON.parse(JSON.stringify(s.setup)), s.log);
    assert.equal(r.retired.score, s.retired.score, `${nat} v${cv}: the server replays it`);
  }
  assert.ok(tally.invited >= 6 && tally.notInvited >= 6, JSON.stringify(tally));
});

test('a world champion gets the envelope straight away, without having it open before', () => {
  let found = null;
  for (let i = 0; i < 30 && !found; i++) {
    const { s, log } = play(newGame(setup(`kaitak-champ-${i}`, 'GB')), { pick: (x) => (atInvite(x) ? 0 : autoPick(x)), until: (x) => atInvite(x) });
    if (atInvite(s)) found = { s, log };
  }
  assert.ok(found, 'a career won the world title');
  const { s, log } = found;
  assert.ok(!s.setup.kaitak);
  assert.equal(s.career.tot.F1.titles, 1, 'the title season itself ends with the envelope');
  const season = log.filter((e) => e.k === 'season').pop();
  assert.equal(season.champion, true);
  assert.equal(season.series, 'F1');
});

test('finishing a career that reached Formula 1 unlocks Kai Tak for the next one, and says so', () => {
  let reached = null;
  let never = null;
  for (let i = 0; i < 16 && !(reached && never); i++) {
    const r = play(newGame(setup(`kaitak-end-${i}`, 'GB', { bg: i % 2 ? 'grafter' : 'prodigy' })), { pick: (x) => (atInvite(x) ? 1 : x.fn % 3 === 0 ? autoPick(x) : x.fn % prompt(x).choices.length) });
    const f1 = r.s.career.tot.F1;
    if (f1.starts && !f1.titles && !reached) reached = r;
    if (!f1.starts && !never) never = r;
  }
  assert.ok(reached, 'a career reached F1 without a title');
  const keys = reached.log.filter((e) => e.k === 'mile' && e.title === 'A secret, unlocked');
  assert.equal(keys.length, 1, 'the end of the career says a secret is unlocked');
  assert.doesNotMatch(keys[0].text, /Kai Tak/, 'without giving the secret away');
  assert.ok(kaiTakUnlocked({ ach: new Set(reached.s.ach), lives: [reached.s.retired] }), 'the next career starts with it');
  // Stopping after one race in F1 is enough: retiring early still finishes a career.
  if (never) {
    assert.ok(!never.log.some((e) => e.k === 'mile' && e.title === 'A secret, unlocked'), 'not for a career that never reached F1');
    assert.ok(!kaiTakUnlocked({ ach: new Set(never.s.ach), lives: [never.s.retired] }));
  }
  // A world title anywhere opens it too, and a daily season counts for nothing.
  assert.ok(kaiTakUnlocked({ ach: new Set(['f1_champ']), lives: [] }));
  assert.ok(!kaiTakUnlocked({ ach: new Set(['f1_win']), lives: [{ day: { pos: 1 }, f1: { starts: 24 } }] }));
  // A career that started with it open says nothing more at the end.
  const open = play(newGame(setup('kaitak-end-open', 'GB', OPEN)));
  assert.ok(!open.log.some((e) => e.k === 'mile' && /A secret, unlocked|Kai Tak is yours/.test(e.title)));
});

test('the server accepts Kai Tak open only on a career it could be open on', () => {
  assert.equal(validateSetup(setup('kt', 'GB', { cv: 4, kaitak: true })).kaitak, true);
  assert.equal('kaitak' in validateSetup(setup('kt', 'GB', { cv: 4 })), false, 'no key when it is closed');
  for (const bad of [{ cv: 3, kaitak: true }, { cv: 4, kaitak: 1 }, { cv: 4, kaitak: 'yes' }, { cv: 4, kaitak: false }]) {
    assert.throws(() => validateSetup(setup('kt', 'GB', bad)), ReplayError, JSON.stringify(bad));
  }
  const s = newGame(setup('kt-retire', 'GB', { cv: 4, kaitak: true }));
  retireNow(s);
  const r = replayCareer(JSON.parse(JSON.stringify(s.setup)), s.log);
  assert.equal(r.setup.kaitak, true);
});

test('winning at Kai Tak earns a secret achievement and plays the runway again', () => {
  // Always the best-looking choice, so somebody wins it.
  let won = null;
  for (let i = 0; i < 16 && !won; i++) {
    const r = play(newGame(setup(`kaitak-win-${i}`, 'GB', OPEN)), { pick: (s) => (atInvite(s) ? 0 : autoPick(s)) });
    if (r.s.ach.includes('kaitak_win')) won = r;
  }
  assert.ok(won, 'a career won at Kai Tak');
  const { s, cuts, log } = won;
  const first = s.career.kaitak.find((m) => m.pos === 1 && !m.dnf);
  assert.equal(s.career.firsts.kaitakwin, first.year);
  assert.equal(log.filter((e) => e.k === 'mile' && e.title === 'Cleared to land').length, 1, 'one milestone, for the first win');
  const wins = s.career.kaitak.filter((m) => m.pos === 1 && !m.dnf).length;
  assert.equal(log.filter((e) => e.k === 'story' && e.title === 'Kai Tak, again').length, wins - 1, 'a line for every win after that');
  const cut = cuts.find((c) => c.title === 'Cleared to land');
  assert.ok(cut, 'a scene for the win');
  assert.equal(cut.scene, 'kaitak');
  assert.equal(cut.year, first.year);
});

test('the achievement keeps its secret until it is won', () => {
  const a = ACH_BY_ID.kaitak_win;
  assert.ok(a && a.secret, 'a secret achievement');
  assert.equal(a.on, 'manual');
  const shown = achWords(a, 'GB', { hidden: true });
  assert.doesNotMatch(`${shown.name} ${shown.desc}`, /Kai Tak|runway/i, 'no spoilers before it is won');
  assert.match(shown.desc, /Beat the game/, 'a hint at how to find it');
  assert.equal(achWords(a, 'GB').name, 'Cleared to land');
  // Every other achievement shows the same either way.
  assert.deepEqual(achWords(ACH_BY_ID.f1_win, 'GB', { hidden: true }), achWords(ACH_BY_ID.f1_win, 'GB'));
});

test('the Kai Tak race reads in Chinese', () => {
  setLang('zh', 'hk');
  const { s } = invited('kaitak');
  const fn = s.fn;
  choose(s, 0);
  while (s.pending?.id.startsWith('kaitak_')) choose(s, 0);
  const fresh = s.feed.filter((e) => e.n > fn - 2 && ['event', 'race', 'chapter', 'mile'].includes(e.k));
  const text = fresh.map((e) => [e.title, e.text, e.out, e.big, e.sub, e.track].filter(Boolean).join(' ')).join(' ');
  assert.match(text, /啟德午夜賽/);
  assert.match(text, /跑道/);
  assert.match(text, /畫格山/);
  assert.match(text, /屯門公路/);
  assert.doesNotMatch(text, /Kai Tak|Checkerboard|runway|undefined/);
  const ach = achWords(ACH_BY_ID.kaitak_win, 'HK');
  const hint = achWords(ACH_BY_ID.kaitak_win, 'HK', { hidden: true });
  for (const w of [ach.name, ach.desc, hint.name, hint.desc]) assert.match(w, /[㐀-鿿]/, w);
});

test('Kai Tak is a special night circuit on no calendar, with a map and a scene', async () => {
  const k = TRACKS.kaitak;
  assert.ok(k && k.special, 'a special event');
  assert.equal(k.nat, 'HK');
  for (const cal of Object.values(CALENDARS)) assert.ok(!cal.includes('kaitak'), 'on no calendar');
  assert.ok(CIRCUITS.kaitak, 'a circuit map');
  assert.ok(isNight('kaitak'), 'raced at night');
  assert.ok(SCENES.includes('kaitak'));
  const places = await import('../js/scenes/places.js');
  assert.equal(typeof places.kaitak, 'function');
});
