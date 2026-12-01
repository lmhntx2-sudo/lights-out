# #88 Hong Kong Edition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The first 1,000 players to win the Hong Kong GP in Formula 1 claim a numbered #88 car. Every career they start afterwards runs it, with a small F1 speed edge and 八號風球 rain mode.

**Architecture:** The engine only reads `setup.car88` (content version 5) and adds a bonus in `prepareRace`. Claims happen outside the engine. The leaderboard function replays the career so far (a new partial replay mode), checks for a Hong Kong win, and hands out the next serial with compare-and-swap. The UI adds the claim button, counter, reveal scene, livery and badges.

**Tech Stack:** vanilla JS ES modules (no build step), three.js r170 in `js/vendor`, Netlify Functions and Blobs, `node --test` (`npm test`).

**Spec:** docs/superpowers/specs/2026-12-01-hk88-limited-car-design.md (approved 1 Dec 2026, together with downloading MaShanZheng-Regular.ttf).

## Global Constraints

- Work on branch `hk88`, made from `main` (3fcb620) in a worktree. Leave `hk-welcome` and its uncommitted changes alone.
- `CONTENT_VERSION` 4 → 5. `node tools/fingerprint.mjs . 40 en 3` must print `e055b5dabd40a9f127bb62279ad96afead05659e6ba6a227f39045b44820f348` and `node tools/fingerprint.mjs . 40 en 4` must print `4118d658f27d0475bb8c3701c92e8ed8a5ccec3a8df354fa9481f45fd244887a` (unchanged).
- `CAR88_TOTAL = 1000`. Serial numbers 1..1000 go out in claim order and never twice.
- The bonus applies only when `setup.car88` is set, the series is `'F1'`, the content version is ≥ 5, and the career is neither a daily season (`isOneSeason`) nor a daily challenge (`s.daily`).
- A claim needs a Formula 1 win at `hongkong` in `career.cups`, in a career on content version ≥ 4 that is not a daily season or challenge.
- No real brands and no official HK regional emblem (our own bauhinia, no stars) anywhere.
- All new text in en, zh, ja and ko. `node tools/i18n-keys.mjs --missing zh|ja|ko` reports 0 missing.
- No commits without the user's OK. Each task ends with a "Commit" step that only stages its files, so the user can OK a single commit at the end. Deploy only with the user's explicit OK.

## Review Focus

1. **A player who claims, then keeps playing the same career:** that career must not gain the bonus (its replay must still match). Test in Task 1: `newGame` without `car88`, then claim; the next `prepareRace` still has no bonus.
2. **The same browser claiming twice, or the same career sent from two browsers:** the first gets the same serial back, the second gets a 409 with the serial already given. Tests in Task 3.
3. **Two claims at the same moment:** they must get different serials. Test in Task 3 (`Promise.all` on one memory store).
4. **Claim number 1,001:** `{ soldOut: true }`, and nothing is written. Test in Task 3.
5. **Being offline, or the server failing during a claim:** the button stays, the win isn't lost, and the error is one plain sentence. Test in Task 4 for `pendingClaim` (store logic). Checked by hand in the browser in Task 7.

---

### Task 1: Engine: content version 5, `setup.car88`, the F1 and rain bonus

**Files:**
- Modify: `js/engine/constants.js` (version note, `CONTENT_VERSION = 5`, add `CAR88`, `CAR88_TOTAL`)
- Modify: `js/engine/helpers.js` (add `car88On`, `hkWin`, `claimable`)
- Modify: `js/engine/race.js:21-46` (bonus and wet crash factor for the player)
- Modify: `js/engine/game.js` `raceCard` (add `rain88: true` when the wet bonus applied)
- Modify: `js/engine/replay.js` `validateSetup` (accept `car88`), `replayCareer` (`partial` option)
- Modify: `tests/content.test.js:107-115` (version 5; cv loop includes 5)
- Create: `tests/hk88.test.js`

**Interfaces:**
- Produces: `CAR88 = { dry: number, wet: number, crashWet: 1.2 }`, `CAR88_TOTAL = 1000` (constants.js). `car88On(s, series) -> boolean`, `hkWin(s) -> boolean`, `claimable(s) -> boolean` (helpers.js). `replayCareer(setup, actions, { maxActions, partial })` returns the state, and with `partial: true` it does not require retirement. `validateSetup` returns `setup.car88 = { serial, owner }`, where owner matches `/^[a-z0-9]{16,40}$/`.

- [ ] **Step 1: Write the failing tests** in `tests/hk88.test.js` (helpers `setup()` and `play()` as in `tests/kaitak.test.js`):

```js
test('validateSetup accepts the #88 from version 5 and only in ordinary careers', () => {
  const car88 = { serial: 7, owner: 'abcdefghijklmnop1234' };
  assert.deepEqual(validateSetup(setup('a', 'GB', { car88, cv: 5 })).car88, car88);
  assert.throws(() => validateSetup(setup('a', 'GB', { car88, cv: 4 })), /too old for the #88/);
  assert.throws(() => validateSetup(setup('a', 'GB', { car88: { serial: 1001, owner: car88.owner }, cv: 5 })), /#88 car setting is not valid/);
  assert.throws(() => validateSetup(setup('a', 'GB', { car88: { serial: 3, owner: 'x' }, cv: 5 })), /#88 car setting is not valid/);
  // daily season: daySetup(day) fields + car88 -> /no #88 car/
});
test('the #88 bonus is Formula 1 only, larger in the wet, and never in a daily season', () => { /* see Step 3 sampler */ });
test('a career without car88 plays exactly as before', () => { /* same seed, cv 5, no car88 vs cv 4: identical log-driven outcome except setup.cv */ });
test('partial replay rebuilds an unfinished career', () => {
  const s = play(newGame(setup('p')), { until: (x) => x.year >= 2029 });
  const r = replayCareer(JSON.parse(JSON.stringify(s.setup)), s.log, { partial: true });
  assert.equal(r.year, s.year);
  assert.throws(() => replayCareer(s.setup, s.log), (e) => e.code === 'unfinished');
});
test('hkWin and claimable read career.cups', () => {
  const s = newGame(setup('h'));
  s.career.cups = [{ y: 2027, s: 'F2', t: 'hongkong' }];
  assert.equal(hkWin(s), false);
  s.career.cups.push({ y: 2028, s: 'F1', t: 'hongkong' });
  assert.equal(hkWin(s), true);
  assert.equal(claimable(s), true);
});
```

The bonus test uses a sampler. Play one career until `s.season?.series === 'F1' && s.season.race == null`. Then, 400 times, set `s.rng = hashSeed('k' + i)` on a clone, call `prepareRace(clone, new Rng(clone), { ...TRACKS.hongkong, rain: X }, 'F1')` and `classify`, and record the player's position. Compare clones with and without `setup.car88` (and `setup.cv = 5`) on the same seeds. The assertions are the spec's targets: mean place gain dry within `[0.3, 0.8]` and wet within `[1.2, 3.0]`. For series `'F2'` the gain is exactly 0. With `setup.mode = 'day'` (one season) the gain is exactly 0.

- [ ] **Step 2: Run them to see them fail.** Run `node --test tests/hk88.test.js`. Expected: FAIL (`car88On` not exported, validateSetup ignores car88, partial unsupported).
- [ ] **Step 3: Implement.**
  - `car88On(s, series)` in helpers.js: `contentVersion(s) >= 5 && !!s.setup?.car88 && series === 'F1' && !isOneSeason(s) && !s.daily`.
  - In `prepareRace`, after the Legend malus: `if (car88On(s, series)) { const b = CAR88.dry + (wet ? CAR88.wet : 0); q += b; rr += b; }`. In the crash line, the factor `(wet ? 1.8 : 1)` becomes `(wet ? (e.id === 'P' && car88On(s, series) ? CAR88.crashWet : 1.8) : 1)`. There must be no new `r.next()` calls (determinism).
  - `raceCard` adds `...(race.wet && car88On(s, se.series) ? { rain88: true } : {})`.
  - `validateSetup`: destructure `car88`, then add the block after `kaitak`, with the messages used in the tests.
  - `replayCareer`: the `partial` flag skips the final `unfinished` check.
  - Start with `CAR88.dry = 1.0`, `CAR88.wet = 3.5`, and adjust until the sampler's targets pass.
- [ ] **Step 4: Run the tests.** `node --test tests/hk88.test.js` should PASS. Then `npm test` (update `content.test.js` to version 5): all pass. Then both fingerprint commands print the hashes in Global Constraints.
- [ ] **Step 5: Stage.** `git add js/engine tests/hk88.test.js tests/content.test.js`

### Task 2: Brush glyphs for 香港

**Files:**
- Create: `tools/glyphs.mjs` (a small TrueType reader: `cmap` format 4, `loca`, `glyf` simple glyphs, quadratic curves to SVG path)
- Create: `js/data/hk88-glyphs.js` (generated: `export const GLYPHS = { '香': 'M…Z', '港': 'M…Z' }` in a 1000-unit em box, y pointing down)
- Download (approved): `https://github.com/google/fonts/raw/main/ofl/mashanzheng/MaShanZheng-Regular.ttf` into `tmp/fonts/`. Gitignored and never shipped. Credit the font and its OFL licence in the README credits.

**Interfaces:** Produces `GLYPHS[ch]`, an SVG path string usable with `new Path2D(GLYPHS[ch])`.

- [ ] **Step 1: Write the failing test** in `tests/hk88.test.js`: `Object.keys(GLYPHS)` equals `['香', '港']`. Each path starts with `M`, has more than 20 commands, and every coordinate is within 0..1000.
- [ ] **Step 2: Run it to see it fail** (module missing).
- [ ] **Step 3: Download the font, write the tool, generate the file.** Run `node tools/glyphs.mjs tmp/fonts/MaShanZheng-Regular.ttf 香港 > js/data/hk88-glyphs.js`.
- [ ] **Step 4: Run the test to see it pass.**
- [ ] **Step 5: Stage.** `git add tools/glyphs.mjs js/data/hk88-glyphs.js tests/hk88.test.js README.md`

### Task 3: Server: claim, counter, ownership check

**Files:**
- Modify: `netlify/lib/leaderboard.mjs`
- Modify: `netlify/functions/leaderboard.mjs` (comment only: the routes)
- Test: `tests/hk88.test.js` (server part; copy `memoryStore()`, `post` and `get` from `tests/leaderboard.test.js:131-156`)

**Interfaces:**
- Consumes: `replayCareer(..., { partial: true })`, `claimable(s)`, `CAR88_TOTAL`.
- Produces:
  - `GET /api/leaderboard?car88` returns `200 { total: 1000, issued, left }`, with the CDN cached 30 s under tag `lb-car88`.
  - `POST /api/leaderboard?claim88` with body `{ setup, actions, owner }` returns `201 { serial, issued, left }` for a new claim, `200 { serial, … }` when the same owner asks again, `200 { soldOut: true, issued: 1000, left: 0 }`, `409 { error, code: 'taken', serial }` when the career was claimed by another owner, or `422 { code: 'nohk' }` when the career has no Hong Kong win.
  - The blob `KEYS.car88 = 'car88/claims'` holds `{ v: 1, claims: [{ n, owner, career, ip, at }] }`.
  - `submit()` refuses `setup.car88` unless `claims` has `{ n: serial, owner }` (422, code `'car88'`). `publicEntry` gets `car88: serial`.

- [ ] **Step 1: Write the failing tests:**
  - `'a Hong Kong winner claims serial 1, and asking again returns 1'`: play seeds `hk88-0..` until `hkWin(s)`, then POST the prefix.
  - `'a career with no Hong Kong win is refused'`: code `nohk`.
  - `'two claims at once get different serials'`: two winning careers, two owners, `Promise.all`; serials are `{1, 2}`.
  - `'claim 1,001 is sold out and writes nothing'`: pre-fill the store with 1,000 claims, then the etag is unchanged.
  - `'one career cannot be claimed by two browsers'`: 409 `taken`.
  - `'a forged car88 submission is refused, a real one is accepted with a badge'`.
  - `'the counter reports issued and left'`.
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Implement** `claim88(req, ctx)` and `car88Count(store)`. Route on `url.searchParams.has('claim88')` and `has('car88')`. Reuse `readBody`, `saltFor`, `rateLimit`, `update` and `HttpError`. Identify the career by `sha(JSON.stringify(s.setup)).slice(0, 20)`.
- [ ] **Step 4: Run the tests to see them pass**, then `npm test`.
- [ ] **Step 5: Stage** the two files and the test.

### Task 4: Client: owner id, ownership, API calls, claim flow, counter

**Files:**
- Modify: `js/store.js` (`owner()`, `car88()`, `setCar88(v)`, `pendingClaim()`, `setPendingClaim(v)`)
- Modify: `js/api.js` (`fetchCar88()`, `claimCar88(s, owner)`, and `localizeError` for the new messages)
- Create: `js/ui/hk88.js` (`car88Line(el)`, `claimButton(app, s)`, `runClaim(app, s)` → reveal + serial dialog)
- Modify: `js/ui/title.js:357` (add `...(car ? { car88: car } : {})` where `car = store.car88()`; counter line; claim offer when `claimable(store.loadGame())` and no ownership)
- Modify: `js/ui/game.js` (race card for the player's F1 win at `hongkong`: the claim button; the `rain88` note on wet race cards)

**Interfaces:**
- Produces: `store.owner() -> string` (24 chars `[a-z0-9]`, made with `crypto.getRandomValues`, kept), `store.car88() -> { serial, owner } | null`, `claimCar88(s, owner) -> Promise<{ serial } | { soldOut }>`.

- [ ] **Step 1: Write failing tests** (node, no DOM) for `store.owner()`: it is stable across calls, matches the regex, and with storage blocked returns a fresh id without throwing. Also `'a claim that fails keeps the pending claim'`, the store logic behind Review Focus 5.
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Implement.** On success, `store.setCar88({ serial, owner })` and clear the pending claim. On failure, keep it and show the localized sentence. The title screen's counter hides itself on any error. When the player owns the #88, the driver builder's race number starts at 88 (they can still change it).
- [ ] **Step 4: Run** `npm test`, then check in the browser at http://localhost:5173 (dev server): play to a Hong Kong win (a quick seed found in Task 3), claim, see the serial, start a new career, and see `setup.car88` set.
- [ ] **Step 5: Stage.**

### Task 5: Looks: the 3D #88, the reveal, the top-down livery, badges

**Files:**
- Create: `js/scenes/hk88.js` (`makeHK88Car({ quality })`, a port of `tmp/hkcar-car.js` using `GLYPHS` with half-size canvases: side 2048×752, top 2048×590; `playerCar(ctx)`; and the scene `hk88(stage, ctx)`, the wet neon pit lane from `tmp/hkcar.html`, simplified, about 7 s, with the serial on screen)
- Modify: `js/scenes/index.js` (register `hk88`), `js/ui/cutscene-pick.js` (`snapshot` passes `car88`), `js/scenes/moments.js:54,165,285,633` and `js/scenes/places.js:1181,1655,1779` (`playerCar(ctx)` instead of `makeCar({ ...ctx.car, helmet: ctx.helmet })`)
- Modify: `js/ui/car.js` (`carSvg({ …, livery: 'hk88' })`), `js/ui/share.js` (serial badge), and the leaderboard list (88 badge for `entry.car88`)
- Test: `tests/cutscene.test.js` (the `hk88` scene is registered, `playerCar` falls back to `makeCar` without `car88`)

- [ ] **Step 1: Write failing tests** for the scene registry and `playerCar` fallback (no WebGL needed, as in the existing cutscene tests).
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Implement.** Check on a phone-size viewport (375×812) that the reveal holds at least 30 fps in the browser pane.
- [ ] **Step 4: Run** `npm test`, and render stills with `tmp/cdp-shot.mjs`. Look at every still at full size.
- [ ] **Step 5: Stage.**

### Task 6: Words in four languages

**Files:** `js/lang/zh.js`, `js/lang/ja.js`, `js/lang/ko.js` (and `*.data.js` if names are data), `README.md` (feature line).

- [ ] **Step 1:** Run `node tools/i18n-keys.mjs --missing zh` (and ja, ko). Expected: it lists the new keys.
- [ ] **Step 2:** Add the translations. zh uses 「#88 香港限量版」, 「八號風球模式」, 「全球限量 1000 架，尚餘 {left} 架」.
- [ ] **Step 3:** Run it again, expecting 0 missing for each language, then `npm test`.
- [ ] **Step 4: Stage.**

### Task 7: Whole check, then the user's OK

- [ ] Run `npm test` (all pass) and both fingerprint commands (hashes as in Global Constraints).
- [ ] Browser: claim flow, offline claim (DevTools offline), sold-out message (local store pre-filled), wet race card note, title counter, reveal on a phone viewport. No console errors.
- [ ] Show the user the stills and the branch diff summary. Ask to commit, merge and deploy (each needs their OK). After deploy, check the live counter answers.

### Task 8 (after deploy): the two promo shorts

- [ ] Edit the user's 9 pictures (`tmp/hk88/1-9.jpg`) clean in a canvas page, `tmp/hk88-shorts.html`: blur or cover the Red Bull, Pirelli, Shell, Ferrari, HSBC and CityU logos and the Mercedes-like car; paint our bauhinia over the flag one in 4, 7, 8 and 9; cover the garbled Chinese.
- [ ] Two 9:16 shorts of 15-20 s with sound, mixing the pictures with real game footage (the reveal, a wet race card). The first second asks a question, e.g. 「全球淨係得 1000 架，你搶唔搶到？」 ("Only 1,000 in the world. Can you grab one?"). Use `/__save/` and look at every frame.
- [ ] Draft the captions (no links, 香港 topics), show the user the videos and texts, and post only after their OK, from Edge as @lightouthk, with Instagram's AI label on.
