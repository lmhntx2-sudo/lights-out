// The global leaderboard, independent of Netlify so tests and the local dev
// server can run it against any store with the Netlify Blobs interface:
//   get(key, { type: 'json' })  getWithMetadata(key, { type: 'json' })
//   setJSON(key, value, { onlyIfNew | onlyIfMatch })  ->  { modified }
//
// A submission is { setup, actions, displayName, score }. The career is
// replayed here with the game's own engine, so only lives the game could
// really have produced get on the board.
//
// Keys:
//   boards/all-time        top 100 by legacy score
//   boards/daily/<date>    top 100 for that daily challenge: goal met first, then score
//   boards/day/<date>      top 100 for that daily season, by points (never on the all-time board)
//   boards/month/<month>   top 100 careers submitted in that Hong Kong month, by legacy score
//   boards/legend          top 100 Legend-difficulty careers, by legacy score
//   entries/<id>           every accepted career in full (private: holds the IP hash)
//   rate/<ip hash>         recent submission times, for rate limiting
//   config/salt            random secret for the IP hash, made on first use
//   car88/claims           the #88 Hong Kong Edition: who holds which of the 1,000
//                          numbered cars (private: owner ids and IP hashes)
import { createHash, randomBytes } from 'node:crypto';
import { replayCareer, replayUntil, ReplayError, MAX_ACTIONS, OWNER_ID } from '../../js/engine/replay.js';
import { claimable, hkWin } from '../../js/engine/helpers.js';
import { fujiWin, fujiClaimable } from '../../js/engine/helpers.js';
import { CAR88_TOTAL, CAR37_TOTAL } from '../../js/engine/constants.js';
import { checkDisplayName } from '../../js/core/displayname.js';
import { dailySetup } from '../../js/engine/daily.js';
import { isBlocked } from './blocklist.mjs';

export const LIMITS = {
  bodyBytes: 100 * 1024,
  actions: MAX_ACTIONS,
  boardSize: 100,
  burst: { max: 5, ms: 10 * 60 * 1000 },
  day: { max: 30, ms: 24 * 60 * 60 * 1000 },
  // New #88 claims per connection (IP hash) in 24 hours.
  claimsPerDay: 2,
};

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const KEYS = {
  all: 'boards/all-time',
  daily: (date) => `boards/daily/${date}`,
  day: (date) => `boards/day/${date}`,
  month: (month) => `boards/month/${month}`,
  legend: 'boards/legend',
  entry: (id) => `entries/${id}`,
  rate: (hash) => `rate/${hash}`,
  salt: 'config/salt',
  car88: 'car88/claims',
  car37: 'car37/claims',
};

export const TAGS = { car37: 'lb-car37', car88: 'lb-car88', all: 'lb-all', daily: (date) => `lb-daily-${date}`, day: (date) => `lb-day-${date}`, month: (month) => `lb-month-${month}`, legend: 'lb-legend' };

const byScore = (a, b) => b.score - a.score || (a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
const byDaily = (a, b) => Number(!!b.daily?.done) - Number(!!a.daily?.done) || byScore(a, b);

const sha = (text) => createHash('sha256').update(text).digest('hex');

class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

const isDate = (d) => typeof d === 'string' && DATE.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
// Months are Hong Kong months (UTC+8), where most of the players are.
export const hkMonth = (ms) => new Date(ms + 8 * 60 * 60 * 1000).toISOString().slice(0, 7);
const isMonth = (m) => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

// A daily challenge counts for its day's board if it is submitted around that
// day: players are in every time zone and a career can run past midnight.
export function dailyOpen(date, now) {
  const t = Date.parse(`${date}T00:00:00Z`);
  const today = Date.parse(`${utcDay(now)}T00:00:00Z`);
  return t >= today - 2 * DAY_MS && t <= today + DAY_MS;
}

// Compare-and-swap on one key, retried when another submission got there first.
async function update(store, key, fn, tries = 8) {
  for (let i = 0; i < tries; i++) {
    const cur = await store.getWithMetadata(key, { type: 'json' });
    const next = fn(cur ? cur.data : null);
    if (next === undefined) return;
    const res = await store.setJSON(key, next, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
    if (res?.modified) return;
    await new Promise((ok) => setTimeout(ok, 15 * 2 ** i + Math.random() * 30));
  }
  throw new HttpError(503, 'The leaderboard is busy. Try again in a moment.');
}

const salts = new WeakMap();

async function saltFor(store, envSalt) {
  if (envSalt) return envSalt;
  if (!salts.has(store)) {
    await store.setJSON(KEYS.salt, { salt: randomBytes(32).toString('hex') }, { onlyIfNew: true });
    const cur = await store.get(KEYS.salt, { type: 'json' });
    salts.set(store, cur.salt);
  }
  return salts.get(store);
}

async function rateLimit(store, ipHash, now) {
  let retryAfter = 0;
  await update(store, KEYS.rate(ipHash), (cur) => {
    const hits = (cur?.hits || []).filter((t) => now - t < LIMITS.day.ms);
    const recent = hits.filter((t) => now - t < LIMITS.burst.ms);
    retryAfter = 0;
    if (recent.length >= LIMITS.burst.max) retryAfter = recent[0] + LIMITS.burst.ms - now;
    else if (hits.length >= LIMITS.day.max) retryAfter = hits[0] + LIMITS.day.ms - now;
    if (retryAfter) return undefined;
    return { hits: [...hits, now] };
  });
  if (retryAfter) {
    const secs = Math.max(1, Math.ceil(retryAfter / 1000));
    const wait = secs > 90 * 60 ? `${Math.ceil(secs / 3600)} hours` : `${Math.ceil(secs / 60)} minutes`;
    throw new HttpError(429, `Too many submissions from your connection. Try again in about ${wait}.`, { headers: { 'Retry-After': String(secs) } });
  }
}

// The driver's own name is shown too, but only if it would pass as a display name.
function driverName(name) {
  const c = checkDisplayName(name, { max: 61 });
  return c.ok && !isBlocked(c.name) ? c.name : null;
}

function publicEntry(id, displayName, sum, at, car88 = null) {
  return {
    id,
    name: displayName,
    driver: driverName(sum.name),
    flag: sum.flag,
    nat: sum.nat,
    number: sum.number,
    color: sum.livery?.color || null,
    tier: sum.tier,
    tierKey: sum.tierKey || null,
    score: sum.score,
    titles: sum.f1.titles,
    wins: sum.f1.wins,
    podiums: sum.f1.podiums,
    starts: sum.f1.starts,
    jrTitles: sum.junior.titles,
    worth: sum.worth,
    age: sum.age,
    endYear: sum.endYear,
    how: sum.how,
    seed: sum.seed,
    daily: sum.daily ? { date: sum.daily.date, done: !!sum.daily.done } : null,
    ...(sum.diff === 'legend' ? { diff: 'legend' } : {}),
    ...(car88 ? { car88: car88.serial } : {}),
    ...(sum.day ? { day: { date: sum.day.date, pos: sum.day.pos, pts: sum.day.pts, wins: sum.day.wins, podiums: sum.day.podiums, met: !!sum.day.met, team: sum.day.team, color: sum.day.color } } : {}),
    at,
  };
}

// Put an entry on a board if it makes the top 100. Returns its rank, or null.
async function place(store, key, entry, cmp) {
  let rank = null;
  await update(store, key, (cur) => {
    const others = (cur?.entries || []).filter((e) => e.id !== entry.id);
    const all = [...others, entry].sort(cmp).slice(0, LIMITS.boardSize);
    const i = all.findIndex((e) => e.id === entry.id);
    rank = i >= 0 ? i + 1 : null;
    const already = cur?.entries?.findIndex((e) => e.id === entry.id);
    if (rank === null || already === i) return undefined;
    return { v: 1, entries: all };
  });
  return rank;
}

async function readBody(req) {
  const declared = Number(req.headers.get('content-length') || 0);
  if (declared > LIMITS.bodyBytes) throw new HttpError(413, 'That career log is too large to submit.');
  const text = await req.text();
  if (text.length > LIMITS.bodyBytes) throw new HttpError(413, 'That career log is too large to submit.');
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'The submission could not be read.');
  }
}

async function submit(req, { store, ip, now, envSalt, purge }) {
  const body = await readBody(req);
  if (!body || typeof body !== 'object') throw new HttpError(400, 'The submission could not be read.');

  const nameCheck = checkDisplayName(body.displayName);
  if (!nameCheck.ok) throw new HttpError(400, `Display name: ${nameCheck.error}`);
  if (isBlocked(nameCheck.name)) throw new HttpError(400, 'Please pick a different display name.');
  const displayName = nameCheck.name;

  const ipHash = sha(`${await saltFor(store, envSalt)}|${ip || 'unknown'}`).slice(0, 32);
  await rateLimit(store, ipHash, now);

  let s;
  try {
    s = replayCareer(body.setup, body.actions, { maxActions: LIMITS.actions });
  } catch (e) {
    if (!(e instanceof ReplayError)) throw e;
    const msg = e.code === 'unfinished' ? 'Only finished careers can go on the leaderboard.' : `This career could not be verified. ${e.message}`;
    throw new HttpError(422, msg, { code: e.code });
  }
  // A career run with the #88 must use a car this owner really claimed.
  const car37 = s.setup.car37;
  if (car37) {
    const cur = await store.get(KEYS.car37, { type: 'json' });
    if (!cur?.claims?.some((c) => c.n === car37.serial && c.owner === car37.owner)) {
      throw new HttpError(422, 'This career runs a #37 that was never claimed.', { code: 'car37' });
    }
  }
  const car88 = s.setup.car88 || null;
  if (car88) {
    const cur = await store.get(KEYS.car88, { type: 'json' });
    if (!cur?.claims?.some((c) => c.n === car88.serial && c.owner === car88.owner)) {
      throw new HttpError(422, 'This career runs a #88 that was never claimed.', { code: 'car88' });
    }
  }
  const sum = s.retired;
  if (body.score != null && body.score !== sum.score) {
    throw new HttpError(422, 'This career did not replay to the same result. That happens when the game is updated while a career is in progress, or when a save has been edited.', { code: 'mismatch' });
  }

  if (sum.day && (!isDate(sum.day.date) || !dailyOpen(sum.day.date, now))) {
    throw new HttpError(422, 'That daily season has closed. Today has a new one.', { code: 'closed' });
  }

  // The same career always gets the same id, so sending it twice is harmless.
  const id = sha(JSON.stringify([s.setup, body.actions])).slice(0, 20);
  const at = new Date(now).toISOString();
  let record = {
    id,
    entry: { ...publicEntry(id, displayName, sum, at, car88), ...(car37 ? { car37: car37.serial } : {}) },
    displayName,
    ipHash,
    at,
    setup: s.setup,
    actions: body.actions,
    summary: { ...sum, at: now },
  };
  const created = await store.setJSON(KEYS.entry(id), record, { onlyIfNew: true });
  const duplicate = !created?.modified;
  if (duplicate) {
    record = await store.get(KEYS.entry(id), { type: 'json' });
    if (record?.removed) throw new HttpError(410, 'This career was removed from the leaderboard.');
  }

  const entry = record.entry;
  // A daily season is scored in points, so it only ever goes on its own day's board.
  if (entry.day) {
    const rank = await place(store, KEYS.day(entry.day.date), entry, byScore);
    await purge?.([TAGS.day(entry.day.date)]);
    return json({ entry, ranks: { all: null, daily: null, day: rank }, duplicate, dayBoard: entry.day.date }, duplicate ? 200 : 201);
  }
  // The month is the one the career was first submitted in, so sending an old
  // career again never moves it to a newer month.
  const month = hkMonth(Date.parse(entry.at));
  const ranks = { all: await place(store, KEYS.all, entry, byScore), daily: null, month: await place(store, KEYS.month(month), entry, byScore), legend: null };
  const tags = [TAGS.all, TAGS.month(month)];
  if (entry.diff === 'legend') {
    ranks.legend = await place(store, KEYS.legend, entry, byScore);
    tags.push(TAGS.legend);
  }
  const daily = entry.daily && isDate(entry.daily.date) && dailyOpen(entry.daily.date, now) ? entry.daily.date : null;
  if (daily) {
    ranks.daily = await place(store, KEYS.daily(daily), entry, byDaily);
    tags.push(TAGS.daily(daily));
  }
  await purge?.(tags);
  return json({ entry, ranks, duplicate, dailyBoard: daily, month }, duplicate ? 200 : 201);
}

async function getBoard(req, { store, now }) {
  const url = new URL(req.url);
  const board = url.searchParams.get('board') || 'all';
  let key;
  let extra = {};
  let tag;
  if (board === 'all') {
    key = KEYS.all;
    tag = TAGS.all;
  } else if (board === 'daily') {
    const date = url.searchParams.get('date');
    if (!isDate(date)) throw new HttpError(400, 'Pick a date as YYYY-MM-DD.');
    key = KEYS.daily(date);
    tag = TAGS.daily(date);
    extra = { date, goal: dailySetup(date).goalText };
  } else if (board === 'legend') {
    key = KEYS.legend;
    tag = TAGS.legend;
  } else if (board === 'month') {
    const month = url.searchParams.get('month') || hkMonth(now);
    if (!isMonth(month)) throw new HttpError(400, 'Pick a month as YYYY-MM.');
    key = KEYS.month(month);
    tag = TAGS.month(month);
    extra = { month };
  } else if (board === 'day') {
    const date = url.searchParams.get('date');
    if (!isDate(date)) throw new HttpError(400, 'Pick a date as YYYY-MM-DD.');
    key = KEYS.day(date);
    tag = TAGS.day(date);
    extra = { date };
  } else if (board === 'car88' || board === 'car37') {
    // The #88 Hong Kong Edition: how many of the 1,000 numbered cars are taken.
    // Only the count goes out; who holds them stays private.
    const cur = await store.get(KEYS[board], { type: 'json' });
    const issued = cur?.claims?.length || 0;
    const total = board === 'car37' ? CAR37_TOTAL : CAR88_TOTAL;
    return json({ board, total, issued, left: Math.max(0, total - issued) }, 200, cdn(TAGS[board]));
  } else {
    throw new HttpError(400, 'Unknown leaderboard.');
  }
  const cur = await store.get(key, { type: 'json' });
  return json({ board, ...extra, entries: cur?.entries || [] }, 200, cdn(tag));
}

// Every GET on this path must vary the CDN cache on the same query keys: Netlify
// keys all answers for a path by one Netlify-Vary, so a different one would let
// two boards share a cached answer.
const cdn = (tag) => ({
  'Cache-Control': 'public, max-age=0, must-revalidate',
  'Netlify-CDN-Cache-Control': 'public, durable, max-age=30, stale-while-revalidate=60',
  'Netlify-Vary': 'query=board|date|month',
  'Netlify-Cache-Tag': tag,
});

// A career as the dice see it, for "one car per career": the setup without the
// names, helmet and race numbers (they change no dice), and the log only up to
// the Hong Kong win, so playing on afterwards is still the same win.
function careerKey(setup, log) {
  const { first, last, helmet, number, legacy, ...rest } = setup;
  const lg = legacy ? { ...legacy, first: null, last: null, number: null, rival: legacy.rival ? { nat: legacy.rival.nat } : null } : null;
  return sha(JSON.stringify([rest, lg, log])).slice(0, 20);
}

// Claim a #88: the career so far is replayed here with the game's own engine and
// has to hold a Formula 1 win at the Hong Kong Grand Prix. Numbers go out in
// order, one per browser (owner) and one per career, and never twice.
async function claimLimited(req, { store, ip, now, envSalt, purge }, edition) {
  const fuji = edition === 'car37';
  const total = fuji ? CAR37_TOTAL : CAR88_TOTAL;
  const track = fuji ? 'Fuji' : 'Hong Kong';
  const number = fuji ? 37 : 88;
  const body = await readBody(req);
  if (!body || typeof body !== 'object' || typeof body.owner !== 'string' || !OWNER_ID.test(body.owner)) {
    throw new HttpError(400, 'The claim could not be read.');
  }
  const ipHash = sha(`${await saltFor(store, envSalt)}|${ip || 'unknown'}`).slice(0, 32);
  await rateLimit(store, ipHash, now);
  // Only as far as the Hong Kong win: that is all a claim needs, and all that identifies it.
  let s;
  let used;
  try {
    ({ s, used } = replayUntil(body.setup, body.actions, fuji ? fujiWin : hkWin, { maxActions: LIMITS.actions }));
  } catch (e) {
    if (!(e instanceof ReplayError)) throw e;
    throw new HttpError(422, `This career could not be verified. ${e.message}`, { code: e.code });
  }
  if (!(fuji ? fujiClaimable(s) : claimable(s))) throw new HttpError(422, `This career has no Formula 1 win at the ${track} Grand Prix.`, { code: fuji ? 'nofuji' : 'nohk' });
  const career = careerKey(s.setup, body.actions.slice(0, used));
  let out = null;
  await update(store, KEYS[edition], (cur) => {
    const claims = cur?.claims || [];
    const mine = claims.find((c) => c.owner === body.owner);
    const taken = claims.find((c) => c.career === career);
    const today = claims.filter((c) => c.ip === ipHash && now - Date.parse(c.at) < LIMITS.day.ms);
    if (mine) out = { serial: mine.n, issued: claims.length };
    else if (taken) out = { taken: taken.n };
    else if (claims.length >= total) out = { soldOut: true };
    else if (today.length >= LIMITS.claimsPerDay) out = { capped: Date.parse(today[0].at) + LIMITS.day.ms - now };
    else {
      out = { serial: claims.length + 1, issued: claims.length + 1, fresh: true };
      return { v: 1, claims: [...claims, { n: out.serial, owner: body.owner, career, ip: ipHash, at: new Date(now).toISOString() }] };
    }
    return undefined;
  });
  if (out.taken) return json({ error: `This ${track} win already claimed #${out.taken} for another browser.`, code: 'taken', serial: out.taken }, 409);
  if (out.capped) {
    const secs = Math.max(1, Math.ceil(out.capped / 1000));
    throw new HttpError(429, `Too many #${number} claims from your connection today. Try again tomorrow.`, { code: 'claims', headers: { 'Retry-After': String(secs) } });
  }
  if (out.soldOut) return json({ soldOut: true, total, issued: total, left: 0 });
  if (out.fresh) await purge?.([TAGS[edition]]);
  return json({ serial: out.serial, total, issued: out.issued, left: Math.max(0, total - out.issued) }, out.fresh ? 201 : 200);
}

// GET  ?board=all | ?board=legend | ?board=month[&month=YYYY-MM] | ?board=day&date=YYYY-MM-DD   ->  { entries }
// GET  ?board=car88                                 ->  { board, total, issued, left }
// POST { setup, actions, displayName, score }      ->  { entry, ranks }
// POST ?claim88 { setup, actions, owner }          ->  { serial, total, issued, left } | { soldOut }
export async function handleLeaderboard(req, { store, ip, now = Date.now(), salt, purge } = {}) {
  try {
    const q = new URL(req.url).searchParams;
    if (req.method === 'GET') return await getBoard(req, { store, now });
    if (req.method === 'POST') {
      const edition = q.has('claim88') ? 'car88' : q.get('claim') === 'car37' ? 'car37' : null;
      const ctx = { store, ip, now, envSalt: salt, purge };
      return edition ? await claimLimited(req, ctx, edition) : await submit(req, ctx);
    }
    return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, POST' });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, ...(e.extra.code ? { code: e.extra.code } : {}) }, e.status, e.extra.headers || {});
    console.error(e);
    return json({ error: 'The leaderboard is having trouble. Try again later.' }, 500);
  }
}

// Moderation: hide a career for good. Its record stays, marked removed, so the
// same career can't simply be submitted again.
export async function removeEntry(store, id) {
  let record = null;
  await update(store, KEYS.entry(id), (cur) => {
    record = cur;
    if (!cur || cur.removed) return undefined;
    return { ...cur, removed: new Date().toISOString() };
  });
  if (!record) return false;
  const drop = (cur) => (cur?.entries?.some((e) => e.id === id) ? { ...cur, entries: cur.entries.filter((e) => e.id !== id) } : undefined);
  await update(store, KEYS.all, drop);
  if (record.entry.daily) await update(store, KEYS.daily(record.entry.daily.date), drop);
  if (record.entry.day) await update(store, KEYS.day(record.entry.day.date), drop);
  else {
    await update(store, KEYS.month(hkMonth(Date.parse(record.entry.at))), drop);
    if (record.entry.diff === 'legend') await update(store, KEYS.legend, drop);
  }
  return true;
}
