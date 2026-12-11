# Lights Out

A formula racing career life simulator for the browser, in the spirit of FootLife.
You start with a battered kart at eight, climb through Formula 4, 3 and 2, and see how
far you get in Formula 1. Every race can throw up a decision: safety car calls, team
orders, last-lap lunges, sponsors, rivals, contracts, money and life off track.

Plain HTML, CSS and JavaScript, with no framework and no build step. The game runs
entirely in the browser and works offline. The only backend is two small Netlify
Functions: the optional global leaderboard and an anonymous play counter.

What's in it: a race number you pick, a helmet in your colours and one of six designs,
team liveries, a map of every circuit (with night and rain skies on the race cards and a
look at the next round), an F1-broadcast-style timing tower, a round-by-round results strip,
Race Control banners, team targets each season, podium and championship celebrations,
a podium with each driver's helmet, short 3D cutscenes for the biggest moments, the Hong
Kong Grand Prix on every F1 calendar (an imaginary night race on the Central harbourfront,
on the layout fans voted for), a secret for players who beat the game, a trophy
room with a cup for every win (engraved with its circuit),
a chart of your championship finishes season by season,
an all-time records table against fictional legends, shareable career-card images,
achievements, a five-minute daily season with streaks, "beat my score" challenge links,
seeds you can share, a Legend difficulty, a global leaderboard with all-time, monthly and
Legend boards, optional
sound effects, and a "Fuel the dev" tip jar.

## Play locally

```bash
npm install   # only needed for the global leaderboard
npm start
```

Then open http://localhost:5173. Opening `index.html` straight from disk won't work,
because browsers block JavaScript modules on `file://` pages.

## Daily season

One Formula 1 season in about five minutes (around 45 presses), new every day. The date
picks a rookie (nationality, driving style, how good they are) and a seat, from the best
car down to the ninth best; a slower car comes with a better driver. Everyone gets the
same grid and the same dice, so only their calls differ. Most points wins the day.

- It is an ordinary career with `s.setup.mode = 'oneseason'` and `s.setup.day` set
  (`js/engine/oneseason.js`). The engine skips karting and the junior ladder, and ends
  after the season review. Careers without a mode are untouched: `node tools/fingerprint.mjs`
  gives the same hash as before. To check careers started on an older content version,
  pass it: `node tools/fingerprint.mjs . 40 en 3`.
- It has its own save, so it never replaces a career in progress, and it earns no career
  achievements (only "Daily driver", for meeting the team target).
- The result card has coloured squares to copy (one per round, no spoilers), a streak
  counter for days played in a row, and a board for the day.
- `/?daily` opens today's season.
- On a real Grand Prix weekend (`js/data/weekends.js`, Hong Kong days, Friday to Sunday)
  the title button, the day's brief, the result card and the share text point at the
  round of the season that is the same race. Words only: the season plays the same. Add
  each new season's weekends to that file.

The older "daily challenge" (a whole career with a goal) is no longer offered. Ones
already in progress still finish and still count on their old board.

## Challenge links

A shared result can carry a score to beat: `/?seed=abc123&vs=12340~3~41~Name` for a
career (legacy score, titles, wins) and `/?daily=2026-11-14&vs=86~7~Name` for a daily
season (points, position). The friend sees the target while they play and a head-to-head
at the end. It is only ever shown as text; nothing in it is trusted or sent to the server
(`js/core/vs.js`). Links also carry the sharer's language (`&l=zh`).

The daily result card can also be saved as a 1080x1920 picture for Instagram, Threads or
WhatsApp stories (`js/ui/dayshare.js`): one tile per round with its flag and circuit,
the car in the day's livery, the points, the team target and the streak.

## Link previews

When a daily season or challenge link is pasted into WhatsApp, Threads, Discord or
Telegram, the preview says what it is ("Alex scored 193 points (P7) in Lights Out daily
season #7. Can you beat it?"), in the sharer's language, with `assets/og-daily.png` for
daily links. A Netlify Edge Function (`netlify/edge-functions/preview.mjs`, logic in
`netlify/lib/preview.mjs`) rewrites only the meta tags of the page head for links with
`?daily` or `?seed=...&vs=...`; every other request passes straight through, and on any
error the page is served as it is. `tmp/og-daily.html?save=1` redraws the image through the
dev server.

`robots.txt`, `sitemap.xml` and the VideoGame structured data in `index.html` are for search
engines.

## Legend difficulty

A second difficulty for players who have run out of records to break, picked when the
driver is built. A Legend career has `s.setup.diff = 'legend'`; a standard one has no
`diff` key and plays exactly as before. Four numbers in `LEGEND`
(`js/engine/constants.js`) make it harder: the driver's own pace in qualifying and the
race, the odds of every decision that depends on a stat, how highly teams rate you when
they make offers, and how fast you improve each year. Over the same 60 seeds a simple
bot wins about a third as many races and a fifth as many titles
(`node tmp/legend-sim.mjs`, if you keep the script). The server replays a Legend career
with the same numbers, a kid starts on the parent's difficulty, and a challenge link from
a Legend career (`&d=legend`) preselects it.

## Custom grid

"Custom grid" on the title screen lets a player give the eleven Formula 1 teams their own
names (a full name and a short one). The names are kept in this browser only
(`store.grid()`, and in backups) and copied into a career's `s.teams` when it starts
(`applyGrid` in `js/core/grid.js`), so a career under way keeps the names it began with.
Nothing else changes: colours, cars, the random draws, the setup the server replays and
the leaderboard all stay as shipped, and the shipped grid stays fictional. "Copy share
link" puts the names in a link (`?grid=<code>`, base64url JSON); opening one shows the
names in the editor and keeps nothing until the player presses "Use this grid". Academy
names in the karting years still use the shipped team names.

## #88 Hong Kong Edition

The first 1,000 players to win the Hong Kong Grand Prix in Formula 1 can claim a numbered
#88 Hong Kong Edition (candy red and gold, a bauhinia of our own, 香港 in brush strokes),
from the race card or the title screen. A claim sends the career so far to the leaderboard
function (`POST ?claim88`), which replays it up to the win, checks for a Formula 1 win at
`hongkong` in a career on content version 4 or later that is not a daily season or
challenge, and hands out the next serial with compare-and-swap on one blob
(`car88/claims`). One car per browser (`store.owner()`) and one per win: a win is the
setup without names, helmet and race numbers plus the log up to the win, so a renamed copy
or a career played on afterwards is the same win, and another browser gets a 409 with its
serial. One connection gets at most two new cars a day (`LIMITS.claimsPerDay`). Serials
never come back, so remove an abuser's claim by marking it, not by deleting it.
`GET ?board=car88` gives the count left, cached like the boards (every GET on the path
sends the same `Netlify-Vary`). A win that was never claimed is kept as a claim to finish
later when a new career or a backup replaces its save; a backup also carries the car
itself, so whoever has the file has the car. Every career started afterwards in that
browser has `s.setup.car88 = { serial, owner }` (content version 5): in Formula 1 the
player gains about half a place in the dry and two in the wet, and the wet crash odds drop
from 1.8 times to 1.2 times ("Signal 8" on the race card; `CAR88` in
`js/engine/constants.js`, frozen once shipped), never in a daily season or challenge. The
leaderboard takes a `car88` career only when the serial and owner match a claim, and shows
its number. The 3D car, its reveal and `playerCar(ctx)` for every cutscene are in
`js/scenes/hk88.js`; cutscenes use a light version (half-size livery, plain materials).
The reveal and the title line offer a share picture with the serial number.

## Global leaderboard

At retirement, players can submit their career under a display name. The boards:

- **All-time:** the top 100 careers by legacy score, standard and Legend together.
- **This month:** the top 100 careers first submitted in the current Hong Kong month. It
  starts again on the first, so a new player has a board they can lead.
- **Legend:** Legend-difficulty careers only.
- **Daily season:** one board per day, by points. A daily season never goes on the other
  boards, and its day's board closes two days later.

Nobody can just post a score. The game records the setup and every button press in the
save (`s.setup` and `s.log`, about 800 short entries per career). The function at
`/api/leaderboard` replays the whole career with the same engine and only accepts it if
it ends in retirement with the score the player claimed. It also rejects anything the
game's buttons couldn't have done, like buying a seat the driver can't afford or playing
a daily season with any driver but the day's.

Abuse protection:

- Display names: 2 to 20 characters, letters (any script), numbers, spaces and basic
  punctuation, checked against a small profanity list in `netlify/lib/blocklist.mjs`.
- At most 5 submissions per 10 minutes and 30 a day from one IP address. Only a salted
  hash of the IP is stored. The salt is random and kept in the blob store, or set
  `LEADERBOARD_SALT` in Netlify's environment variables to choose it.
- Request bodies over 100 KB and logs over 12,000 actions are refused.
- Submitting the same career twice changes nothing.

Data lives in Netlify Blobs, in a store called `leaderboard`. Deploy previews, branch
deploys and local runs each use their own store (`leaderboard-deploy-preview` and so on),
so testing never touches the real board. Reads are cached on Netlify's CDN for 30 seconds,
and each new submission purges that cache.

Moderation: list the boards and take a career off for good with

```bash
NETLIFY_AUTH_TOKEN=your-personal-access-token node tools/leaderboard-admin.mjs list
NETLIFY_AUTH_TOKEN=your-personal-access-token node tools/leaderboard-admin.mjs remove <entry id>
```

Add `--local` to work on the data from `npm start` instead (kept in `tmp/blobs`).

Locally, `npm start` runs the real function against Netlify's own local Blobs server, so
you can submit careers and see the boards without deploying. `netlify dev` works too.

If you change how the engine plays out (events, odds, balance), careers that were in
progress when the change went live replay differently on the server and get refused.
Careers started after the change are fine. Text-only changes are safe. To add content
without breaking careers in progress, bump `CONTENT_VERSION` in `js/engine/constants.js`
and gate the new content on `contentVersion(s)`: every career keeps the version it
started with (`s.setup.cv`, missing means 1), and the server replays it with that version.

## Play stats

To show how many people play, the game sends a few events to `/api/stats`: the game
was opened, a career started or finished, a daily season started or finished. Each event carries only a random id
made in that browser (kept in localStorage, never in backups), so the counter can count
people rather than page loads. The server keeps a salted hash of that id and nothing
else about the player. Browsers with Global Privacy Control or Do Not Track turned on
send nothing.

Counts are kept per Hong Kong day (UTC+8): visitors (browsers that opened the game),
players (browsers that started a career or a daily season), careers started and finished,
daily seasons started and finished, plus all-time totals. One connection can send at most 120 events an hour. See them at
`/stats.html` (not linked from the game, and kept out of search engines), or as JSON from
`GET /api/stats?days=30`.

Data lives in Netlify Blobs in a store called `stats`. Deploy previews, branch deploys
and `npm start` each use their own store, so testing never adds to the real numbers.
Set `STATS_SALT` in Netlify's environment variables to choose the hash salt; otherwise
it uses `LEADERBOARD_SALT`, or a random salt kept in the store.

## Fuji Grand Prix and #37 Fuji Edition

Content version 6 adds the Fuji Grand Prix as the winter F1 finale at Lake Kawaguchi.
Win it in a career to claim one of 3,776 numbered Fuji Editions. Pick an owned
edition when starting a career. The #37 gives an F1 pace bonus and improves
composure choices taken in the car.

Preview the scenes locally with `#cutscene=fujigp` and `#cutscene=car37`.
The fictional circuit is derived from OpenStreetMap contributors (ODbL).

## Cutscenes

The biggest moments of a career play a short 3D scene, 7 to 9 seconds long:

- the F1 debut, with the five red lights going out
- the first Grand Prix win: the chequered flag, then the podium and the champagne
- every world title
- the proposal, on a beach after the race
- the baby on the way
- retirement

The home crowd gets its own scene for a driver's first F1 start or first win as the
country's first, a first home win, and the Macau Grand Prix. Hong Kong gets a neon street
and the harbour, and the first Hong Kong Grand Prix gets cars racing past a packed
waterfront grandstand at night, the Ferris wheel and the skyline. The secret has a scene
of its own too (no spoilers here). Japan gets Suzuka in spring, with Mt Fuji and the Ferris wheel. Korea
gets the Han river, with the clap rhythm of "Dae-han-min-guk". Taiwan gets sky lanterns
and Taipei 101, and Macau gets the Guia Circuit and Grand Lisboa. Everyone else gets a
grandstand in their flag's colours.

At most one scene plays per button press. They are skippable (Skip, Escape, Enter, Space
or a tap) and can be switched off in Settings. They are off by default when race
animations are off, which is also the default for anyone who asks their system for
reduced motion.

The scenes are built in code from simple shapes with [three.js](https://threejs.org)
(`js/vendor/three.module.min.js`, r170, MIT). There are no model or texture files.
three.js and the scenes load in the background once a career is on screen, so the game
itself loads as fast as before. Without WebGL, or if loading fails, the game just carries
on without them.

Which moment gets a scene is decided in `js/ui/cutscene-pick.js`, from the career before
and after a press. It never touches the engine, so careers play and replay exactly the same
with or without cutscenes. To try a scene on its own, run `npm start` and open
`http://localhost:5173/#cutscene=jp` (or `hk`, `kr`, `tw`, `mo`, `home:FR`, `debut`,
`win`, `title`, `proposal`, `baby`, `retire`, `hkgp`, `kaitak`). Add `@4.5` to stop at 4.5 seconds.

## Second generation

If a career ends with a kid (say yes to the romance, the ring and the big news), the kid can
carry it on: the retirement card offers "Continue with your kid". The kid keeps the surname and
nationality and starts from the parent's helmet colours. The background depends on how the
parent's career went. A parent who retired worth $500M or more means paddock royalty and
nothing on top. Anyone else's kid is a karting prodigy with up to $1M and +7 fame from the
family, which never adds up to more than a royalty start. Five family events only happen in
these careers: the press comparing you to your parent, the parent on the pit wall or in the
commentary box, the family race number, the kid of the parent's old rival, and living in the
parent's shadow. The retirement card and Hall of Fame show the family line, and the all-time
records list the parent next to the kid.

Everything the kid inherits travels in `setup.legacy`, so the global leaderboard can replay the
kid's career like any other. `validateLegacy` in `js/engine/replay.js` bounds every field,
checks that the parent's record adds up, and recomputes the background, money and fame from the
parent's net worth and tier. Ordinary careers have no `legacy` field and play exactly as before.

## Set up donations ("Fuel the dev")

Amounts are in Hong Kong dollars: HK$30, HK$50, HK$100 and HK$200. Edit `js/config.js` and
fill in any of these payment methods. Each one you fill in shows up in the donation window,
with a switcher when there is more than one.

- **Card (Stripe)**: put a Stripe payment page in `methods.card.url`, or give each amount its
  own Stripe Payment Link in `tiers[].stripe`.
- **PayPal**: put your PayPal.me name in `methods.paypal.me`. Each amount card then opens
  `paypal.me/yourname/50HKD` and so on, with the amount filled in. Any other PayPal link
  can go in `methods.paypal.url`.
- **PayMe**: save your QR code as `assets/donate-qr.png` and set
  `methods.payme.qr: 'assets/donate-qr.png'`. Your `payme.hsbc` link can go in
  `methods.payme.url` for people on their phones.
- **Buy Me a Coffee**: `methods.bmc.url` (currently a placeholder).
- `nudgeCooldownDays`: the game shows a small, dismissable coffee reminder after a first
  Grand Prix win or a world title, at most once per this many days. Supporters never see it.

Until at least one method is filled in, the donation window says the tip jar opens soon
and the reminders stay off. On localhost it also shows a red note so you don't forget.

Where the donation prompt appears:

- a "Fuel the dev" button on the title screen and in the in-game header
- the retirement screen, at the end of every career
- the gentle reminder after big moments (above)

Supporters can claim a gold helmet ring, gold and chrome helmet colours and the
"Pit crew" achievement. Payments can't be verified without a backend, so this is an
honour system.

## Deploy

The game is a static site, but the global leaderboard needs Netlify (Functions and Blobs).

- **Netlify**: connect the repo or deploy with the Netlify CLI. `netlify.toml` has the build
  command (`node tools/build.mjs`, which copies the site into `dist/`), the publish folder
  and the function settings. Drag-and-drop deploys don't include functions, so the
  leaderboard won't work with those.
- **Anywhere else** (Vercel, GitHub Pages): deploy the project root as a static site. The
  game works; the leaderboard buttons just say it isn't available.
- **Game portals** (itch.io, Newgrounds, Game Jolt): `node tools/build.mjs --portal` makes
  `tmp/lights-out-web.zip`, an HTML5 upload with `index.html` at the top. A portal serves the
  game from its own domain, so this copy points the leaderboard and the play counter at the
  live site (`SERVER.origin` in `js/config.js`), and both functions answer cross-site
  requests (`netlify/lib/cors.mjs`). Nothing in the API depends on cookies or logins, and
  the rate limits still apply.

## Develop

```bash
npm test                     # plays 120+ full careers headless, checks invariants and the leaderboard
node tools/balance.mjs 80    # outcome stats per background, for tuning difficulty
node tools/fingerprint.mjs   # one hash over 40 careers; compare with an older copy of js/
```

Some state is kept only for display: `s.career.cups` (one entry per race win, for the
trophy room) and `s.season.rounds` (each round's result, for the results strip). Writing
them takes no dice and changes nothing else, so replays and the leaderboard are
unaffected, and the fingerprint leaves them out so old and new copies still compare
equal. Careers saved before they existed fall back to their season history.

The leaderboard tests replay recorded careers, check that tampered logs are refused, and
run the real function against a local Blobs server (that one is skipped until
`npm install` has been run).

Where things live:

| Path | What it is |
| --- | --- |
| `js/engine/events.js` | Every decision moment. Add new events here. |
| `js/data/teams.js` | Teams, colours, academies (all fictional). |
| `js/data/tracks.js` | Circuits and calendars. |
| `js/data/nations.js` | Playable nationalities, home races, sponsor markets. |
| `js/engine/constants.js` | Series, backgrounds, driving styles, training. |
| `js/engine/market.js` | Contracts, offers, AI careers, car development. |
| `js/engine/achievements.js` | Achievements. |
| `js/engine/replay.js` | Rebuilds a career from its setup and action log, for the leaderboard. |
| `js/engine/legacy.js` | Retirement summary, epilogue, all-time records, and what a parent hands down to a kid. |
| `js/ui/` | Title screen, game screen, dialogs, donations. |
| `js/ui/car.js`, `js/ui/helmet.js` | The car (top-down, in any livery) and helmet (side-on, six designs) art, as SVG. |
| `js/ui/trophies.js` | The trophy room, the career chart and the results strip. |
| `js/engine/oneseason.js`, `js/ui/day.js` | The daily season: what each date hands out, its result and score, and the text to share. |
| `js/core/vs.js` | Challenge links: packing and reading the score to beat. |
| `js/data/circuits.js`, `js/ui/circuit.js` | Circuit maps (one SVG path per track) and how they're drawn. `tools/circuits.mjs` rebuilds the data; see the top of that file. |
| `js/ui/cutscene-pick.js`, `js/ui/cutscene.js` | Which moment gets a cutscene, and the player that shows it. |
| `js/scenes/` | The 3D cutscenes: `kit.js` (props and effects), `moments.js`, `places.js`. |
| `js/vendor/three.module.min.js` | three.js r170, for the cutscenes. |
| `js/i18n.js` | Languages: English, 繁體中文 (Traditional Chinese), 日本語 (Japanese) and 한국어 (Korean). |
| `js/engine/events.zh.js`, `events.ja.js`, `events.ko.js` | The words for every event in each language, keyed by event id. |
| `js/lang/zh.js`, `ja.js`, `ko.js` and their `.data.js` files | The interface in each language, and names of tracks, nations, achievements and so on. |
| `js/api.js` | The browser side of the global leaderboard. |
| `netlify/functions/leaderboard.mjs` | The leaderboard function (`/api/leaderboard`). |
| `netlify/functions/stats.mjs` | The anonymous play counter (`/api/stats`). |
| `netlify/lib/` | Leaderboard and play counter logic, and the name blocklist. Not shipped to players. |
| `js/stats.js` | The browser side of the play counter. |
| `stats.html` | The play stats page for the developer. |

The same seed plus the same choices always replays the same career, in any language.

## Languages

The game is in English, 繁體中文 (written for Hong Kong and Taiwan players), 日本語 and
한국어. It starts in 繁體中文 when the browser's language is zh-HK, zh-TW, zh-MO or
zh-Hant, in Japanese or Korean when it is ja or ko, and in English otherwise. Players
switch with the 🌐 picker on the title screen or in Settings. Place names follow the
browser's region where Hong Kong and Taiwan spell them differently (意大利 or 義大利).

English text is the key for its own translation. When you add or change an event, add its
words to `js/engine/events.zh.js`, `events.ja.js` and `events.ko.js` with the same choices in
the same order; for any other text, run `node tools/i18n-keys.mjs --missing zh` (or `ja`,
`ko`) to list what still needs translating. `npm test` fails if something is missing in any
language, so a new event cannot ship half-translated.

Korean particles change with the word before them (이/가, 을/를), so in Korean text a
name is followed by 선수 or 님, and a team by 팀, before any particle.

The social preview image (`assets/og.png`) and app icons were drawn in the browser and saved
through the local dev server's `/__save/` endpoint, which only exists in `tools/serve.mjs`.

## Credits

Flag emoji are from [Twemoji](https://github.com/jdecked/twemoji), licensed CC-BY 4.0,
packaged as a font by [country-flag-emoji-polyfill](https://github.com/talkjs/country-flag-emoji-polyfill)
(MIT). The typeface is Saira, served by Google Fonts. Circuit outlines are from
[f1-circuits](https://github.com/bacinger/f1-circuits) (MIT, Copyright 2019-2025 Tomislav
Bacinger); the Yeongam, Misano and Vallelunga outlines are derived from
[OpenStreetMap](https://www.openstreetmap.org/copyright) data, © OpenStreetMap
contributors, available under the Open Database Licence. Macau's is drawn by hand, and the
imaginary Hong Kong circuits are traced along real roads on an OpenStreetMap map. The cutscenes use
[three.js](https://github.com/mrdoob/three.js) (MIT, Copyright 2010-2024 three.js authors). The
香港 brush strokes on the #88 Hong Kong Edition are the outlines of two characters from
[Ma Shan Zheng](https://github.com/google/fonts/tree/main/ofl/mashanzheng) (SIL Open Font License 1.1).

All teams, drivers and sponsors are fictional. This is a fan-made game and isn't affiliated
with Formula 1, the FIA or any team.
