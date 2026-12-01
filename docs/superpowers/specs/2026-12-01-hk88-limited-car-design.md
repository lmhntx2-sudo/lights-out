# #88 Hong Kong Edition: a limited car for the first 1,000 Hong Kong GP winners

Design, 1 December 2026. Asked for by the user: "a limited edition car unlockable for the first 1000 players that win
the Hong Kong prix", "a slight speed advantage", "some unique feature", the look "exactly like" their reference
picture (tmp/ref-hkcar.webp; the 3D mockup is tmp/hkcar.html), and the feature built before the two promo shorts go out.

## Why

A scarce, numbered reward ("only 1,000, 312 left") gives players a reason to win in Hong Kong, come back, and show it
off, and gives the Instagram and Threads posts a real hook. Promotion is the bottleneck; this is a feature built to be
shared.

## How a player gets it

1. Win the Hong Kong Grand Prix in Formula 1, in any career from content version 4, when the race arrived (any
   difficulty, second-generation careers included), so players who won it since 28 November count too. Daily seasons
   and daily challenges don't count.
2. The race card of that win shows a "Claim your #88" button, and so does the title screen while the saved career has
   an unclaimed Hong Kong win. It sits outside the game engine, so claiming never changes the career or its replay.
   The owner id is a random id the browser keeps.
3. The button sends the career so far (setup and action log) and the browser's owner id to the server. The server
   replays it with the game's own engine, checks for a Formula 1 win at `hongkong` in `career.cups`, and hands out
   the next number. One car per browser and one per career; rate-limited like leaderboard submissions.
4. A reveal follows: the car in the wet neon pit lane (the mockup scene, made lighter), with the serial number
   (#0427 / 1000) and a share picture.
5. Offline or the server is down: the claim waits and is offered again on the next visit. When all 1,000 are gone,
   the button says so instead.

## What owning it does

- Every career started after the claim runs the #88. The current career keeps its own rules, so its replay stays
  exact.
- Looks: the #88 Hong Kong livery (candy red and gold, bauhinia, 香港 brush calligraphy, gold skyline, 88) on the
  player's car in the 3D scenes, in the top-down car on race cards, and on share pictures with the serial number.
  The race number 88 is offered by default.
- Slight speed edge, in Formula 1 only (the #88 is a Formula 1 car): a small bonus to the player's qualifying and race
  rating. It will be tuned by simulation to about half a place per race for an average driver. It never turns a
  backmarker into a winner on its own.
- Unique feature, 八號風球 mode: in wet races the #88 gets a further bonus (about two places) and its crash risk in
  the wet falls from ×1.8 to ×1.2. Wet race cards say so.
- Daily seasons and challenges never get the #88, so those boards stay equal. All-time, monthly and Legend board
  entries made with the #88 carry a small #88 badge.

## Server (netlify/lib/leaderboard.mjs, same store)

- `GET /api/leaderboard?car88`: `{ issued, left }`, cached briefly. It feeds the "N left" counter on the title
  screen.
- `POST /api/leaderboard?claim88`: `{ setup, actions, owner }` returns `{ serial }`, `{ soldOut }` or an error.
- One blob, `car88/claims`, holds the list of claims (serial, owner, IP hash, time, career hash). It is written with
  `onlyIfMatch`, so two players can never get the same number.
- A career submitted with `setup.car88` is accepted only if that serial and owner pair is in the list.
- `replay.js` gets a partial mode (no retirement needed), used only for claims.

## Engine and versions

- `CONTENT_VERSION` 5. `setup.car88 = { serial, owner }` is valid only from version 5, and never with a daily mode.
  Careers without it replay exactly as before; the version 3 and 4 fingerprints must not change.
- `prepareRace` adds the bonus for the player when the career has the #88 and the series is Formula 1.

## Screens and translations

- Title screen: the "#88 · 1,000 only · N left" line (only shown when the server answers), and the owner's badge.
- The 3D #88 from the mockup, made light enough for phones (smaller textures, simpler materials), used for the
  player's car in cutscenes when the career has it.
- The 香港 calligraphy is drawn from a free (SIL Open Font License) brush font, saved as shapes, so it looks the same
  on every phone.
- All new text in English, Chinese, Japanese and Korean.

## Not included

No payments, no accounts, no trading of serial numbers.

## Known limits

- "One per browser": someone could clear their browser and win Hong Kong again for a second number. That costs a
  real Hong Kong GP win each time, which is fine for a free game.
- The promo shorts go out only after this is live and deployed with the user's OK.

## Left to the builder

The exact bonus sizes (tuned by simulation), the claim button and reveal layout, how the counter is cached, and the
light version of the 3D model.
