// The Hong Kong Grand Prix: an imaginary night race on the Central harbourfront,
// the layout fans picked in a vote in November 2026. From content version 4 it is
// on every Formula 1 calendar, for every driver, the week after Singapore.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, prompt, advance, choose, pickOffer, autoPick } from '../js/engine/game.js';
import { replayCareer } from '../js/engine/replay.js';
import { pickCutscene, snapshot } from '../js/ui/cutscene-pick.js';
import { setLang } from '../js/i18n.js';

afterEach(() => setLang('en'));

const setup = (seed, nat, extra = {}) => ({
  seed, first: 'Test', last: 'Driver', nat, style: 'fighter', bg: 'royalty', helmet: { c1: '#F2F2F2', c2: '#E8002D' }, number: 44, ...extra,
});

function bestOffer(s, offers) {
  const ok = offers.map((o, i) => ({ o, i })).filter(({ o }) => (o.kind === 'seat' || o.kind === 'stay' || o.kind === 'reserve') && !(o.cost && o.cost > s.driver.money));
  const rank = (o) => (o.series === 'F1' ? 100 : 0) + ({ F2: 30, F3: 20, F4: 10 }[o.series] || 0) + (o.kind === 'reserve' ? -50 : 0) + (o.tier || 0) * 2;
  ok.sort((a, b) => rank(b.o) - rank(a.o));
  return !ok.length || s.driver.age >= 37 ? offers.length - 1 : ok[0].i;
}

// A whole career, one button at a time, the way the game screen plays it. Records
// every decision, each F1 calendar, the feed as it happens and the cutscene each
// press would show.
function play(s) {
  const seen = new Set();
  const cals = [];
  const log = [];
  const cuts = [];
  for (let k = 0; k < 30000 && s.stage !== 'retired'; k++) {
    const before = snapshot(s);
    const lastN = s.fn;
    const pendN = s.pending?.n;
    const pendId = s.pending?.id || null;
    const p = prompt(s);
    if (p.type === 'choice') {
      seen.add(s.pending.id);
      choose(s, s.fn % 3 === 0 ? autoPick(s) : s.fn % p.choices.length);
    } else if (p.type === 'offers') pickOffer(s, bestOffer(s, p.offers));
    else advance(s);
    const se = s.season;
    if (se?.series === 'F1' && cals[cals.length - 1]?.year !== se.year) cals.push({ year: se.year, cal: se.cal.slice() });
    const fresh = s.feed.filter((e) => e.n > lastN);
    log.push(...fresh);
    const cut = pickCutscene(s, before, fresh, pendN ? s.feed.find((e) => e.n === pendN) : null, { pendId, nowPending: s.pending?.id || null });
    if (cut) cuts.push({ ...cut, year: s.year });
  }
  return { s, seen, cals, log, cuts };
}

// Careers from Hong Kong and from elsewhere that reached F1, played once and shared by the tests.
const runs = [];
for (const nat of ['HK', 'GB', 'JP', 'BR']) {
  for (let i = 0, got = 0; i < 12 && got < 2; i++) {
    const r = play(newGame(setup(`hongkong-${nat.toLowerCase()}-${i}`, nat)));
    if (r.cals.length) {
      runs.push({ nat, ...r });
      got++;
    }
  }
}
const hk = runs.filter((r) => r.nat === 'HK');

test('careers from Hong Kong and elsewhere reached Formula 1', () => {
  assert.equal(runs.length, 8);
});

test('the Hong Kong Grand Prix is on every F1 calendar from the first season, for every driver, the week after Singapore', () => {
  for (const { nat, s, cals, log } of runs) {
    for (const { cal, year } of cals) {
      assert.equal(cal.filter((id) => id === 'hongkong').length, 1, `${nat} ${year}: once`);
      assert.equal(cal.indexOf('hongkong'), cal.indexOf('singapore') + 1, `${nat} ${year}: the week after Singapore`);
    }
    const ann = log.filter((e) => e.k === 'mile' && e.title === 'Formula 1 comes to Hong Kong');
    assert.equal(ann.length, 1, `${nat}: announced once`);
    assert.equal(s.career.firsts.hkgp, cals[0].year, `${nat}: in the first F1 season`);
    assert.equal(/home race/.test(ann[0].text), nat === 'HK', `${nat}: a home race only for a Hongkonger`);
    assert.ok(log.some((e) => e.k === 'race' && e.trackId === 'hongkong'), `${nat}: raced on the harbourfront`);
  }
});

test('the server replays a career with the Hong Kong Grand Prix to the same result', () => {
  for (const { s } of runs) {
    const saved = JSON.parse(JSON.stringify(s));
    const r = replayCareer(saved.setup, saved.log);
    assert.equal(r.retired.score, s.retired.score);
    assert.equal(r.rng, s.rng);
  }
});

test('race weekend at Central: its own decision, and a home crowd for a Hongkonger', () => {
  const seen = new Set(runs.flatMap((r) => [...r.seen]));
  assert.ok(seen.has('hk_gp'), 'the Central decision came up');
  // Hong Kong has no other home race, so a home-race event for a Hongkonger can only be this one.
  assert.ok(hk.some((r) => r.seen.has('home_race')), 'the home crowd came up');
});

test('the announcement plays the race on the harbourfront, captioned with the race', () => {
  for (const { nat, s, cuts } of runs) {
    const cut = cuts.find((c) => c.year === s.career.firsts.hkgp && c.sub === 'Hong Kong Grand Prix');
    assert.ok(cut, `${nat}: a scene for the announcement in ${s.career.firsts.hkgp}`);
    assert.equal(cut.scene, 'hkgp');
    assert.equal(cut.title, 'Formula 1 comes to Hong Kong');
    assert.equal(cut.kicker, '🇭🇰');
  }
});

test('the Central choice plays the harbour afterwards, and the announcement scene is unchanged', () => {
  const choices = runs.flatMap((r) => r.cuts.filter((c) => c.scene === 'hkgpchoice'));
  assert.ok(choices.length >= 1, 'a career took the Hong Kong call');
  for (const c of choices) {
    assert.ok(c.title && c.sub);
    assert.equal(c.before, undefined);
    assert.ok(c.branch && (c.branch.picked === 0 || c.branch.picked === 1));
    assert.equal(typeof c.branch.ok, 'boolean');
  }
  for (const { cuts } of runs) {
    const ann = cuts.filter((c) => c.scene === 'hkgp');
    assert.equal(ann.length, 1, 'the first-time harbour scene still plays once');
    assert.equal(ann[0].title, 'Formula 1 comes to Hong Kong');
  }
});

test('the harbourfront race is a scene the player can build', async () => {
  const { SCENES } = await import('../js/ui/cutscene-pick.js');
  const places = await import('../js/scenes/places.js');
  assert.ok(SCENES.includes('hkgp'));
  assert.equal(typeof places.hkgp, 'function');
});

test('the daily season stays on the usual calendar, so a day plays the same before and after the update', async () => {
  const { daySetup, ONE_SEASON } = await import('../js/engine/oneseason.js');
  for (const date of ['2026-11-28', '2026-12-05', '2027-01-16', '2027-04-04']) {
    const d = daySetup(date);
    const base = { seed: d.seed, first: 'A', last: 'B', nat: d.nat, style: d.style, bg: d.bg, helmet: { c1: '#F2F2F2', c2: '#E8002D' }, number: 7, daily: null, mode: ONE_SEASON, day: date };
    const runs = [3, 4].map((cv) => {
      const s = newGame({ ...base, cv });
      for (let k = 0; k < 3000 && s.stage !== 'retired'; k++) {
        const p = prompt(s);
        if (p.type === 'choice') choose(s, autoPick(s));
        else advance(s);
      }
      return s;
    });
    assert.ok(!runs[1].season.cal.includes('hongkong'), `${date}: no Hong Kong round in the daily season`);
    const plain = (s) => JSON.stringify({ ...s, setup: { ...s.setup, cv: 0 } }, (k, v) => (k === 'at' ? undefined : v));
    assert.equal(plain(runs[1]), plain(runs[0]), `${date}: the same season on version 3 and version 4`);
  }
});

test('no career from before version 4 races in Hong Kong', () => {
  for (const nat of ['HK', 'GB']) {
    for (let i = 0; i < 3; i++) {
      const { s, seen, cals } = play(newGame(setup(`no-hongkong-${nat}-${i}`, nat, { cv: 3 })));
      assert.ok(cals.every(({ cal }) => !cal.includes('hongkong')), `${nat} v3: no Hong Kong on the calendar`);
      assert.ok(!s.career.firsts.hkgp, `${nat} v3: no announcement`);
      assert.ok(!seen.has('hk_gp'), `${nat} v3: no Central decision`);
    }
  }
});
