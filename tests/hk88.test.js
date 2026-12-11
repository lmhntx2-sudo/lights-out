// The #88 Hong Kong Edition: a numbered limited car for the first 1,000 players
// who win the Hong Kong Grand Prix in Formula 1. Careers started after the claim
// carry setup.car88 (content version 5): a small Formula 1 speed edge, and
// 八號風球 mode, a bigger edge and fewer crashes in the wet. Never in a daily
// season or a daily challenge, and a career that started without it never gets it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, prompt, advance, choose, pickOffer, autoPick } from '../js/engine/game.js';
import { replayCareer, validateSetup } from '../js/engine/replay.js';
import { car88On, hkWin, claimable, fujiWin } from '../js/engine/helpers.js';
import { CAR88_TOTAL } from '../js/engine/constants.js';
import { chanceOf } from '../js/engine/story.js';
import { prepareRace, classify } from '../js/engine/race.js';
import { Rng, hashSeed } from '../js/core/rng.js';
import { TRACKS } from '../js/data/tracks.js';
import { ONE_SEASON, daySetup } from '../js/engine/oneseason.js';
import { handleLeaderboard, KEYS } from '../netlify/lib/leaderboard.mjs';

const OWNER = 'abcdefghijklmnop1234';
const CAR = { serial: 7, owner: OWNER };
const setup = (seed, nat = 'GB', extra = {}) => ({
  seed, first: 'Test', last: 'Driver', nat, style: 'fighter', bg: 'prodigy', helmet: { c1: '#F2F2F2', c2: '#E8002D' }, number: 44, ...extra,
});

function bestOffer(s, offers) {
  const ok = offers.map((o, i) => ({ o, i })).filter(({ o }) => (o.kind === 'seat' || o.kind === 'stay' || o.kind === 'reserve') && !(o.cost && o.cost > s.driver.money));
  const rank = (o) => (o.series === 'F1' ? 100 : 0) + ({ F2: 30, F3: 20, F4: 10 }[o.series] || 0) + (o.kind === 'reserve' ? -50 : 0) + (o.tier || 0) * 2;
  ok.sort((a, b) => rank(b.o) - rank(a.o));
  return !ok.length || s.driver.age >= 37 ? offers.length - 1 : ok[0].i;
}

// The buttons, one call at a time; `until(s)` stops early.
export function play(s, { until } = {}) {
  for (let k = 0; k < 30000 && s.stage !== 'retired'; k++) {
    if (until?.(s)) break;
    const p = prompt(s);
    if (p.type === 'choice') choose(s, s.fn % 3 === 0 ? autoPick(s) : s.fn % p.choices.length);
    else if (p.type === 'offers') pickOffer(s, bestOffer(s, p.offers));
    else advance(s);
  }
  return s;
}

// ------------------------------------------------------------ the setup

test('validateSetup accepts the #88 from version 5 and only in ordinary careers', () => {
  assert.equal(CAR88_TOTAL, 1000);
  assert.deepEqual(validateSetup(setup('a', 'GB', { car88: CAR, cv: 5 })).car88, CAR);
  assert.throws(() => validateSetup(setup('a', 'GB', { car88: CAR, cv: 4 })), /too old for the #88/);
  assert.throws(() => validateSetup(setup('a', 'GB', { car88: { serial: 1001, owner: OWNER }, cv: 5 })), /#88 car setting is not valid/);
  assert.throws(() => validateSetup(setup('a', 'GB', { car88: { serial: 0, owner: OWNER }, cv: 5 })), /#88 car setting is not valid/);
  assert.throws(() => validateSetup(setup('a', 'GB', { car88: { serial: 3, owner: 'x' }, cv: 5 })), /#88 car setting is not valid/);
  assert.throws(() => validateSetup(setup('a', 'GB', { car88: true, cv: 5 })), /#88 car setting is not valid/);
  const d = daySetup('2026-12-01');
  const day = setup(d.seed, d.nat, { style: d.style, bg: d.bg, mode: ONE_SEASON, day: d.date, cv: 5 });
  assert.equal(validateSetup(day).mode, ONE_SEASON);
  assert.throws(() => validateSetup({ ...day, car88: CAR }), /no #88 car/);
  // Only the two fields go through.
  assert.deepEqual(validateSetup(setup('a', 'GB', { car88: { ...CAR, extra: 1 }, cv: 5 })).car88, CAR);
  // An ordinary setup has no car88 key at all.
  assert.equal('car88' in validateSetup(setup('a', 'GB', { cv: 5 })), false);
});

// ------------------------------------------------------------ the edge on track

// Careers played until the player has a Formula 1 race seat: a front-runner or
// two and some midfield drivers, so the average is an average driver's.
const f1s = [];
function f1States(n = 4) {
  for (let i = 0; f1s.length < n && i < 80; i++) {
    const s = play(newGame(setup(`hk88-f1-${i}`)), { until: (x) => x.season?.series === 'F1' && x.career.role === 'race' && !x.season.race });
    if (s.season?.series === 'F1' && s.career.role === 'race') f1s.push(s);
  }
  assert.ok(f1s.length >= n, 'careers reach a Formula 1 seat');
  return f1s.slice(0, n);
}
const f1State = () => f1States(1)[0];

// The player's average finishing place over the same 400 dice, with and without the #88.
function meanPlace(base, { car88 = false, rain = 0, mode = null } = {}) {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < 250; i++) {
    const s = structuredClone(base);
    s.setup.cv = 5;
    if (car88) s.setup.car88 = { ...CAR };
    else delete s.setup.car88;
    if (mode) s.setup.mode = mode;
    s.rng = hashSeed(`hk88-dice-${i}`);
    const { order } = classify(prepareRace(s, new Rng(s), { ...TRACKS.hongkong, rain }, 'F1'));
    const p = order.findIndex((e) => e.id === 'P');
    if (p >= 0) {
      sum += p + 1;
      n++;
    }
  }
  assert.ok(n > 200, 'the player races');
  return sum / n;
}

test('the #88 is a little quicker in Formula 1 and a lot quicker in the wet', () => {
  const all = f1States(4);
  const avg = (f) => all.reduce((t, s) => t + f(s), 0) / all.length;
  const dry = avg((s) => meanPlace(s) - meanPlace(s, { car88: true }));
  const wet = avg((s) => meanPlace(s, { rain: 1 }) - meanPlace(s, { car88: true, rain: 1 }));
  assert.ok(dry >= 0.3 && dry <= 0.8, `dry gain ${dry.toFixed(2)} places`);
  assert.ok(wet >= 1.2 && wet <= 3.0, `wet gain ${wet.toFixed(2)} places`);
});

test('the #88 does nothing outside Formula 1 or in a daily season', () => {
  const s = structuredClone(f1State());
  s.setup.cv = 5;
  s.setup.car88 = { ...CAR };
  assert.equal(car88On(s, 'F1'), true);
  assert.equal(car88On(s, 'F2'), false);
  assert.equal(car88On({ ...s, setup: { ...s.setup, cv: 4 } }, 'F1'), false);
  assert.equal(car88On({ ...s, daily: { date: '2026-12-01' } }, 'F1'), false);
  const base = f1State();
  assert.equal(meanPlace(base, { car88: true, mode: ONE_SEASON }), meanPlace(base, { mode: ONE_SEASON }));
});

test('a wet race card says when 八號風球 mode helped', () => {
  const s = structuredClone(f1State());
  s.setup.cv = 5;
  s.setup.car88 = { ...CAR };
  for (const e of s.feed) e.old = true;
  const fresh = (x, wet) => x.feed.find((e) => e.k === 'race' && !e.old && e.series === 'F1' && !!e.wet === wet && e.me);
  play(s, { until: (x) => fresh(x, true) && fresh(x, false) });
  assert.equal(fresh(s, true)?.rain88, true, 'a wet Formula 1 race card with the #88');
  assert.ok(fresh(s, false), 'a dry Formula 1 race card too');
  assert.equal(fresh(s, false).rain88, undefined, 'a dry one has no note');
});

// ------------------------------------------------------------ old careers stay as they were

test('a career without the #88 plays exactly as before', () => {
  const a = play(newGame(setup('hk88-same', 'GB', { cv: 4 })));
  const b = play(newGame(setup('hk88-same', 'GB', { cv: 5 })));
  assert.deepEqual(b.log, a.log);
  const { at: _a, ...ra } = a.retired;
  const { at: _b, ...rb } = b.retired;
  assert.deepEqual(rb, ra);
});

test('partial replay rebuilds an unfinished career', () => {
  const s = play(newGame(setup('hk88-partial')), { until: (x) => x.year >= 2029 });
  assert.notEqual(s.stage, 'retired');
  const saved = JSON.parse(JSON.stringify(s));
  const r = replayCareer(saved.setup, saved.log, { partial: true });
  assert.equal(r.year, s.year);
  assert.deepEqual(r.log, s.log);
  assert.throws(() => replayCareer(saved.setup, saved.log), (e) => e.code === 'unfinished');
});

// ------------------------------------------------------------ who can claim

test('hkWin and claimable read the career cups', () => {
  const s = newGame(setup('hk88-cups'));
  assert.equal(hkWin(s), false);
  s.career.cups = [{ y: 2027, s: 'F2', t: 'hongkong' }];
  assert.equal(hkWin(s), false);
  s.career.cups.push({ y: 2028, s: 'F1', t: 'hongkong' });
  assert.equal(hkWin(s), true);
  assert.equal(claimable(s), true);
  assert.equal(claimable({ ...s, setup: { ...s.setup, mode: ONE_SEASON } }), false);
  assert.equal(claimable({ ...s, daily: { date: '2026-12-01' } }), false);
  assert.equal(claimable({ ...s, setup: { ...s.setup, cv: 3 } }), false);
  assert.equal(claimable({ ...s, setup: { ...s.setup, cv: 4 } }), true);
});

// ------------------------------------------------------------ the brush calligraphy

test('the 香港 brush glyphs are shapes the livery can draw', async () => {
  const { GLYPHS } = await import('../js/data/hk88-glyphs.js');
  assert.deepEqual(Object.keys(GLYPHS), ['香', '港']);
  for (const [ch, d] of Object.entries(GLYPHS)) {
    assert.match(d, /^M/, `${ch} starts with a move`);
    assert.ok((d.match(/[MLQZ]/g) || []).length > 20, `${ch} has real strokes`);
    const nums = d.match(/-?\d+(\.\d+)?/g).map(Number);
    assert.ok(nums.every((v) => v >= -50 && v <= 1050), `${ch} fits the 1000-unit square`);
  }
});

// ------------------------------------------------------------ the server: claims and the counter

function memoryStore() {
  const data = new Map();
  let n = 0;
  return {
    data,
    async get(key) {
      const v = data.get(key);
      return v ? JSON.parse(v.body) : null;
    },
    async getWithMetadata(key) {
      const v = data.get(key);
      return v ? { data: JSON.parse(v.body), etag: v.etag, metadata: {} } : null;
    },
    async setJSON(key, value, { onlyIfNew, onlyIfMatch } = {}) {
      const cur = data.get(key);
      if ((onlyIfNew && cur) || (onlyIfMatch && cur?.etag !== onlyIfMatch)) return { modified: false };
      const etag = `"${++n}"`;
      data.set(key, { body: JSON.stringify(value), etag });
      return { modified: true, etag };
    },
  };
}
const NOW = Date.parse('2026-12-05T12:00:00Z');
let ipN = 0;
const ctx = (store) => ({ store, ip: `10.0.0.${++ipN}`, now: NOW });
const claimReq = (s, owner) => new Request('https://x.test/api/leaderboard?claim88', { method: 'POST', body: JSON.stringify({ setup: s.setup, actions: s.log, owner }) });
const OWNER_B = 'zyxwvutsrqponmlk9876';
const OWNER_C = 'cccccccccccccccc1111';

// Careers played until they win the Hong Kong Grand Prix in Formula 1, then stopped there.
const winners = [];
let nextSeed = 0;
function hkWinners(n) {
  for (; winners.length < n && nextSeed < 200; nextSeed++) {
    const i = nextSeed;
    const s = play(newGame(setup(`hk88-win-${i}`)), { until: hkWin });
    if (hkWin(s)) winners.push(JSON.parse(JSON.stringify(s)));
  }
  assert.ok(winners.length >= n, 'careers that win in Hong Kong');
  return winners.slice(0, n);
}

test('a Hong Kong winner claims #1, and asking again gives #1 back', async () => {
  const store = memoryStore();
  const [w] = hkWinners(1);
  assert.notEqual(w.stage, 'retired', 'claimed mid-career');
  const res = await handleLeaderboard(claimReq(w, OWNER), ctx(store));
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), { serial: 1, total: 1000, issued: 1, left: 999 });
  const again = await handleLeaderboard(claimReq(w, OWNER), ctx(store));
  assert.equal(again.status, 200);
  assert.equal((await again.json()).serial, 1);
  const count = await handleLeaderboard(new Request('https://x.test/api/leaderboard?board=car88'), ctx(store));
  assert.deepEqual(await count.json(), { board: 'car88', total: 1000, issued: 1, left: 999 });
  const saved = await store.get(KEYS.car88);
  assert.equal(saved.claims.length, 1);
  assert.equal(saved.claims[0].owner, OWNER);
});

test('a career without a Hong Kong win cannot claim', async () => {
  const store = memoryStore();
  const s = play(newGame(setup('hk88-nowin')), { until: (x) => x.year >= 2028 });
  assert.equal(hkWin(s), false);
  const res = await handleLeaderboard(claimReq(s, OWNER), ctx(store));
  assert.equal(res.status, 422);
  assert.equal((await res.json()).code, 'nohk');
  const bad = await handleLeaderboard(claimReq(s, 'NOT AN ID'), ctx(store));
  assert.equal(bad.status, 400);
});

test('two claims at the same moment get different numbers', async () => {
  const store = memoryStore();
  const [a, b] = hkWinners(2);
  const res = await Promise.all([handleLeaderboard(claimReq(a, OWNER), ctx(store)), handleLeaderboard(claimReq(b, OWNER_B), ctx(store))]);
  const serials = (await Promise.all(res.map((r) => r.json()))).map((x) => x.serial).sort();
  assert.deepEqual(serials, [1, 2]);
});

test('one Hong Kong win claims one car, for one browser', async () => {
  const store = memoryStore();
  const [w] = hkWinners(1);
  await handleLeaderboard(claimReq(w, OWNER), ctx(store));
  const res = await handleLeaderboard(claimReq(w, OWNER_B), ctx(store));
  assert.equal(res.status, 409);
  const body = await res.json();
  assert.equal(body.code, 'taken');
  assert.equal(body.serial, 1);
});

test('every leaderboard GET, the #88 counter too, varies the CDN cache on the same keys', async () => {
  // Netlify needs one Netlify-Vary for every answer on a path, or answers share a cache entry.
  const store = memoryStore();
  const vary = new Map();
  for (const q of ['', '?board=all', '?board=legend', '?board=month', '?board=day&date=2026-12-05', '?board=daily&date=2026-12-05', '?board=car88']) {
    const res = await handleLeaderboard(new Request(`https://x.test/api/leaderboard${q}`), ctx(store));
    assert.equal(res.status, 200, q);
    vary.set(q, res.headers.get('Netlify-Vary'));
  }
  assert.equal(new Set(vary.values()).size, 1, JSON.stringify([...vary]));
  const count = await handleLeaderboard(new Request('https://x.test/api/leaderboard?board=car88'), ctx(store));
  assert.deepEqual(await count.json(), { board: 'car88', total: 1000, issued: 0, left: 1000 });
  assert.equal(count.headers.get('Netlify-Cache-Tag'), 'lb-car88');
});

test('a Hong Kong win counts once, whatever the name, helmet or race number', async () => {
  const store = memoryStore();
  const [w] = hkWinners(1);
  assert.equal((await handleLeaderboard(claimReq(w, OWNER), ctx(store))).status, 201);
  const looks = [{ first: 'Other' }, { last: 'Person' }, { helmet: { c1: '#000000', c2: '#FFFFFF' } }, { number: 9 }];
  for (const [i, change] of looks.entries()) {
    const res = await handleLeaderboard(claimReq({ setup: { ...w.setup, ...change }, log: w.log }, `looks${i}`.padEnd(16, 'x')), ctx(store));
    assert.equal(res.status, 409, JSON.stringify(change));
    assert.equal((await res.json()).serial, 1);
  }
  // Playing on after the win and claiming from another browser is still the same win.
  const more = play(JSON.parse(JSON.stringify(w)), { until: (s) => s.log.length >= w.log.length + 12 });
  assert.ok(more.log.length > w.log.length);
  const res = await handleLeaderboard(claimReq(more, OWNER_C), ctx(store));
  assert.equal(res.status, 409);
  assert.equal((await store.get(KEYS.car88)).claims.length, 1);
});

test('one connection claims at most two new cars a day', async () => {
  const store = memoryStore();
  const ws = hkWinners(4);
  const at = (i) => ({ store, ip: '10.9.9.9', now: NOW + i * 11 * 60 * 1000 });
  const owner = (i) => `capowner${i}`.padEnd(16, 'x');
  assert.equal((await handleLeaderboard(claimReq(ws[0], owner(0)), at(0))).status, 201);
  assert.equal((await handleLeaderboard(claimReq(ws[1], owner(1)), at(1))).status, 201);
  const third = await handleLeaderboard(claimReq(ws[2], owner(2)), at(2));
  assert.equal(third.status, 429);
  assert.equal((await third.json()).error, 'Too many #88 claims from your connection today. Try again tomorrow.');
  // Asking again for a car already held is not a new claim.
  assert.equal((await handleLeaderboard(claimReq(ws[0], owner(0)), at(3))).status, 200);
  // A day later the connection can claim again.
  const later = await handleLeaderboard(claimReq(ws[3], owner(3)), { store, ip: '10.9.9.9', now: NOW + 25 * 60 * 60 * 1000 });
  assert.equal(later.status, 201);
  assert.equal((await later.json()).serial, 3);
});

test('claim number 1,001 is sold out and changes nothing', async () => {
  const store = memoryStore();
  const claims = Array.from({ length: 1000 }, (_, i) => ({ n: i + 1, owner: `owner${String(i).padStart(12, '0')}`, career: `c${i}`, ip: 'x', at: '2026-12-01T00:00:00.000Z' }));
  await store.setJSON(KEYS.car88, { v: 1, claims });
  const etag = store.data.get(KEYS.car88).etag;
  const [w] = hkWinners(1);
  const res = await handleLeaderboard(claimReq(w, OWNER), ctx(store));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { soldOut: true, total: 1000, issued: 1000, left: 0 });
  assert.equal(store.data.get(KEYS.car88).etag, etag);
});

test('the leaderboard takes a #88 career only with a real claim, and badges it', async () => {
  const store = memoryStore();
  const [w] = hkWinners(1);
  await handleLeaderboard(claimReq(w, OWNER), ctx(store));
  const run = (car88, seed) => play(newGame(setup(seed, 'GB', { car88 })));
  const real = run({ serial: 1, owner: OWNER }, 'hk88-real');
  const sub = (s) => new Request('https://x.test/api/leaderboard', { method: 'POST', body: JSON.stringify({ setup: s.setup, actions: s.log, displayName: 'Speedy', score: s.retired.score }) });
  const ok = await handleLeaderboard(sub(real), ctx(store));
  assert.equal(ok.status, 201);
  assert.equal((await ok.json()).entry.car88, 1);
  const forged = run({ serial: 2, owner: OWNER_C }, 'hk88-forged');
  const no = await handleLeaderboard(sub(forged), ctx(store));
  assert.equal(no.status, 422);
  assert.equal((await no.json()).code, 'car88');
  const plain = play(newGame(setup('hk88-plain')));
  const p = await handleLeaderboard(sub(plain), ctx(store));
  assert.equal(p.status, 201);
  assert.equal('car88' in (await p.json()).entry, false);
});

// ------------------------------------------------------------ the browser: owner id and a claim that waits

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

test('a browser keeps one owner id for its #88', async () => {
  const { store } = await import('../js/store.js');
  globalThis.localStorage = fakeStorage();
  try {
    const id = store.owner();
    assert.match(id, /^[a-z0-9]{24}$/);
    assert.equal(store.owner(), id, 'the same id every time');
    assert.equal(store.car88(), null);
    store.setCar88({ serial: 12, owner: id });
    assert.deepEqual(store.car88(), { serial: 12, owner: id });
  } finally {
    delete globalThis.localStorage;
  }
  // Blocked storage: still an id, never an error.
  assert.match(store.owner(), /^[a-z0-9]{24}$/);
});

test('a claim that could not reach the server waits for the next visit', async () => {
  const { store } = await import('../js/store.js');
  globalThis.localStorage = fakeStorage();
  try {
    assert.equal(store.pendingClaim(), null);
    const claim = { setup: { seed: 'x' }, actions: ['a', 'c1'] };
    store.setPendingClaim(claim);
    assert.deepEqual(store.pendingClaim(), claim);
    store.setPendingClaim(null);
    assert.equal(store.pendingClaim(), null);
  } finally {
    delete globalThis.localStorage;
  }
});

test('once all 1,000 are gone, a win offers "all claimed" instead of a claim', async () => {
  const { store } = await import('../js/store.js');
  const { claimOffer } = await import('../js/ui/hk88.js');
  const [w] = hkWinners(1);
  globalThis.localStorage = fakeStorage();
  try {
    assert.equal(claimOffer(w).kind, 'claim');
    assert.deepEqual(claimOffer(w).src, { setup: w.setup, log: w.log });
    assert.equal(claimOffer(null).kind, 'none');
    store.setCar88SoldOut(true);
    assert.equal(claimOffer(w).kind, 'soldout');
    assert.equal(claimOffer(null).kind, 'none', 'nothing to claim, nothing to say');
    store.setCar88({ serial: 3, owner: OWNER });
    assert.equal(claimOffer(w).kind, 'none', 'a browser with a car is offered nothing');
  } finally {
    delete globalThis.localStorage;
  }
});

test('a Hong Kong win nobody claimed survives a new career or a backup replacing it', async () => {
  const { store } = await import('../js/store.js');
  const [w] = hkWinners(1);
  const plain = play(newGame(setup('hk88-keep')), { until: (s) => s.year >= 2027 });
  const kept = { setup: w.setup, actions: w.log };
  globalThis.localStorage = fakeStorage();
  try {
    assert.equal(store.keepClaim(w), true);
    assert.deepEqual(store.pendingClaim(), kept);
    assert.equal(store.keepClaim(plain), false, 'one claim waiting is enough');
    assert.deepEqual(store.pendingClaim(), kept);
    store.setPendingClaim(null);
    assert.equal(store.keepClaim(plain), false, 'nothing to claim');
    assert.equal(store.keepClaim(null), false);
    assert.equal(store.pendingClaim(), null);
    // A backup that replaces the saved career keeps its win too.
    store.saveGame(w);
    store.importAll({ app: 'lights-out', v: 1, save: plain });
    assert.deepEqual(store.pendingClaim(), kept);
    // A browser that already holds a car has nothing to keep.
    store.setPendingClaim(null);
    store.setCar88({ serial: 4, owner: OWNER });
    assert.equal(store.keepClaim(w), false);
  } finally {
    delete globalThis.localStorage;
  }
});

test('the #88 share text names the number and how to get one', async () => {
  const { car88ShareText } = await import('../js/ui/hk88.js');
  const text = car88ShareText(27, 'https://lights-out.example');
  assert.match(text, /#0027/);
  assert.match(text, /1,000/);
  assert.match(text, /Hong Kong Grand Prix/);
  assert.ok(text.endsWith('https://lights-out.example'));
});

test('a backup takes the #88 to a new browser, and never replaces one already there', async () => {
  const { store } = await import('../js/store.js');
  const mine = { serial: 7, owner: 'a'.repeat(24) };
  globalThis.localStorage = fakeStorage();
  let file;
  try {
    store.setCar88(mine);
    file = JSON.parse(JSON.stringify(store.exportAll()));
    assert.deepEqual(file.car88, mine);
  } finally {
    delete globalThis.localStorage;
  }
  // A new phone: the car comes with the backup.
  globalThis.localStorage = fakeStorage();
  try {
    store.importAll(file);
    assert.deepEqual(store.car88(), mine);
  } finally {
    delete globalThis.localStorage;
  }
  // A browser with its own car keeps it.
  globalThis.localStorage = fakeStorage();
  try {
    const own = { serial: 3, owner: 'b'.repeat(24) };
    store.setCar88(own);
    store.importAll(file);
    assert.deepEqual(store.car88(), own);
  } finally {
    delete globalThis.localStorage;
  }
  // A broken or made-up value in the file is ignored.
  for (const car88 of [{ serial: 0, owner: 'a'.repeat(24) }, { serial: 1001, owner: 'a'.repeat(24) }, { serial: 5, owner: 'NOT VALID' }, 'x', 5]) {
    globalThis.localStorage = fakeStorage();
    try {
      store.importAll({ ...file, car88 });
      assert.equal(store.car88(), null, JSON.stringify(car88));
    } finally {
      delete globalThis.localStorage;
    }
  }
});

// ------------------------------------------------------------ the looks

test('the #88 reveal is one of the cutscenes', async () => {
  const { SCENES } = await import('../js/ui/cutscene-pick.js');
  const { BUILDERS } = await import('../js/scenes/index.js');
  assert.ok(SCENES.includes('hk88'));
  assert.equal(typeof BUILDERS.hk88, 'function');
});

test('cutscenes give the player the #88 only in a career that runs it', async () => {
  const { carKind } = await import('../js/scenes/hk88.js');
  const { sceneContext } = await import('../js/ui/cutscene.js');
  assert.equal(carKind({ car88: true }), 'hk88');
  assert.equal(carKind({ car: { color: '#fff' } }), 'team');
  const s = structuredClone(f1State());
  s.setup.cv = 5;
  assert.equal(sceneContext(s).car88, false);
  s.setup.car88 = { ...CAR };
  assert.equal(sceneContext(s).car88, true);
  s.career.series = 'F2';
  assert.equal(sceneContext(s).car88, false, 'the #88 is a Formula 1 car');
});

test('a finished #88 career keeps its number for the share picture', () => {
  const s = play(newGame(setup('hk88-sum', 'GB', { car88: { ...CAR } })));
  assert.equal(s.retired.car88, CAR.serial);
  const plain = play(newGame(setup('hk88-sum')));
  assert.equal('car88' in plain.retired, false);
});

test('the top-down car can wear the #88 livery', async () => {
  const { carSvg } = await import('../js/ui/car.js');
  const svg = carSvg({ number: 88, hk88: true });
  assert.match(svg, /class="hk88"/);
  assert.match(svg, /#e4b64e/i, 'gold');
  assert.doesNotMatch(carSvg({ number: 88 }), /class="hk88"/);
});

test('Fuji is the final round in version 6 F1 careers and gives Japanese drivers a home race', () => {
  const s = play(newGame(setup('hk88-win-0', 'JP', { cv: 6 })), { until: x => x.season?.series === 'F1' });
  assert.equal(s.season.series, 'F1');
  assert.equal(s.season.cal.at(-1), 'fuji');
  assert.equal(s.season.cal.filter(id => id === 'fuji').length, 1);
  assert.ok(s.career.firsts.fujigp);
  const old = play(newGame(setup('hk88-win-0', 'JP', { cv: 5 })), { until: x => x.season?.series === 'F1' });
  assert.equal(old.season.cal.at(-1), 'abudhabi');
});

test('Fuji claims replay an actual win and allocate within the Fuji edition only', async () => {
  let winner;
  for (let i = 0; i < 40 && !winner; i++) {
    const career = play(newGame(setup('fuji-win-' + i, 'JP', { cv: 6 })), { until: fujiWin });
    if (fujiWin(career)) winner = career;
  }
  assert.ok(winner, 'a reproducible Fuji win');
  const db = memoryStore();
  const call = (career, owner) => handleLeaderboard(new Request('https://x.test/api/leaderboard?claim=car37', {
    method: 'POST', body: JSON.stringify({ setup: career.setup, actions: career.log, owner }),
  }), ctx(db));
  const before = await call(newGame(setup('before-fuji', 'JP', { cv: 6 })), OWNER);
  assert.equal(before.status, 422);
  const claimed = await call(winner, OWNER);
  assert.equal(claimed.status, 201);
  assert.deepEqual(await claimed.json(), { serial: 1, total: 3776, issued: 1, left: 3775 });
  const retry = await call(winner, OWNER);
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).serial, 1);
  assert.equal((await call(winner, OWNER_B)).status, 409);
  assert.equal(await db.get(KEYS.car88), null);
  const board = await handleLeaderboard(new Request('https://x.test/api/leaderboard?board=car37'), ctx(db));
  assert.deepEqual(await board.json(), { board: 'car37', total: 3776, issued: 1, left: 3775 });
});

test('the #37 applies eight points of composure chance only in the F1 race seat', () => {
  const config = setup('fuji-calm', 'JP', { cv: 6, car37: CAR });
  assert.deepEqual(validateSetup(config).car37, CAR);
  assert.throws(() => validateSetup({ ...config, cv: 5 }), /#37 car setting/);
  assert.throws(() => validateSetup({ ...config, car88: CAR }), /#37 car setting/);
  const s = newGame(config);
  s.stage = 'race';
  s.season = { series: 'F1' };
  s.driver.stats.composure = 75;
  const ch = { stat: 'composure', base: 50 };
  assert.equal(chanceOf(s, ch, 'race'), chanceOf(s, ch, 'between') + 8);
  assert.equal(chanceOf(s, ch, 'race'), chanceOf(s, ch, 'kaitak'));
  s.season.series = 'F2';
  assert.equal(chanceOf(s, ch, 'race'), chanceOf(s, ch, 'between'));
});
