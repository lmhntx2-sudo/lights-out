# Fuji: the Fuji Grand Prix at Lake Kawaguchi, and the #37 Fuji Edition

Design, 10 December 2026. The second round of the Hong Kong playbook: a fan vote picks a track, the track goes into
the game, and a numbered car rewards the players who win there. Modelled on the Hong Kong Grand Prix (commit 3fcb620)
and the #88 Hong Kong Edition (commit 6587ed4, `docs/superpowers/specs/2026-12-01-hk88-limited-car-design.md`).

## Why

The Cantonese vote Reel of 3 December asked where Formula 1 should race in Tokyo, with Mt Fuji as a twist option E.
Fuji won (5 of the 6 visible votes), and the Reel promised that the winner would be built into Lights Out. Keeping
that promise gives the next Reels their hook ("you picked it, it's in the game"), and a numbered car gives players a
reason to reach Formula 1, win at Fuji, come back and share it. Promotion is the bottleneck, so this is built to be
filmed and shared, like Hong Kong.

## What the user decided

- 2 December: a Mt Fuji theme track and a Mt Fuji theme car.
- 10 December: the car is the one in their three photos (`C:\Users\lmhnt\f1life\tmp\fuji-ref\1.jpg` cockpit view,
  `2.jpg` racing with Fuji behind, `3.jpg` studio shot), number 37. Build the car, the track, a full cutscene and
  everything that comes with Fuji.
- 10 December: "winter calendar": Fuji is a points round on every Formula 1 calendar, held in winter.
- 10 December: "ok" to the race as played back to them: the name, the last round of the season, new careers only,
  the lake lap driven anticlockwise with the bridge pointing at Fuji, the pit straight and grandstand on the north
  shore, dry winters with snow when it is wet, the announcement, race-day decision, map and translations, a second
  home race for Japanese drivers, and the announcement scene.

Everything else here is marked as my call, for the user to check.

## Goals

- Keep the vote's promise: the Lake Kawaguchi lap the fans picked is a real round, raced by everyone who reaches
  Formula 1 in a career started from now on.
- A numbered #37 Fuji Edition that looks like the user's photos and is worth winning and showing off.
- A full cutscene made from the three photos, good enough to film for the "it's in the game" Reels.

## Non-goals

- The other Tokyo options (Odaiba, Shibuya, Ginza, the Shuto C1 loop).
- Fuji in Formula 2, 3 or 4, or in the daily season.
- Payments, accounts, trading serial numbers.
- The promo Reels themselves. They are made after this is deployed, with the user's OK.

## Anti-goals (a failure even if everything else works)

- Any career already under way, #88 careers included, replaying differently or being refused by the leaderboard.
- Anything on the car or in the scenes that reads as the Rising Sun or a sun disc, or any real brand (a tyre maker, a
  real circuit's name, sponsors).
- A counter that makes the game look empty (see "The counter" below).
- Scenes that stutter on phones.

## Constraints

- Vanilla JS ES modules with no build step, three.js r170 in `js/vendor`, Netlify Functions and Blobs, `npm test`.
- `CONTENT_VERSION` 5 → 6. Everything new is gated on `contentVersion(s) >= 6`. `node tools/fingerprint.mjs . 40 en 3`,
  `... en 4` and `... en 5` print the same hashes as before the change.
- The #88 keeps everything it has: `setup.car88`, the `car88/claims` blob, `POST ?claim88`, `GET ?board=car88` and
  their replies (cached old pages still call them), and the `CAR88` numbers.
- Daily seasons and daily challenges get no Fuji round and no limited car, so those boards stay equal.
- Scenes hold about 30 fps on a phone-size viewport (375×812), the #88's bar.
- No Rising Sun, no sun disc and no Japanese flag on the car. No real brands anywhere.
- All new text in English, Chinese, Japanese and Korean; `node tools/i18n-keys.mjs --missing zh|ja|ko` reports 0.
- Work on branch `claude/practical-golick-a207ec`. Commits end with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. No merge, push or deploy without the user's OK.
- The map is derived from OpenStreetMap: credit it (ODbL) the way Hong Kong is credited.

## Approaches

**The car system.** Two ways were considered:

1. *A small table of limited cars* (picked). The #88's claim system becomes generic: one entry per car, holding its
   setup key, the track that must be won, the content version it needs, how many exist, its bonus numbers, its blob
   key and cache tag, and its livery, scene and words. The #88 is the first entry and behaves exactly as today. The
   #37 is the second.
2. *A copy of the #88's code for the #37* (claim37, car37On, store.car37 and so on). Quicker today, but every fix to
   the claim path has to be made twice, and the playbook is meant to repeat (a third country makes three copies).

Picked 1 (my call; the user left the how to me): it is the second car and probably not the last, and there is one
claim path to keep secure.

**The 3D car.** Two ways were considered:

1. *Reuse the #88's body* (`js/scenes/hk88.js`) with the livery as a parameter, a new Fuji livery drawn on its
   canvases, and a new cockpit view for the first shot (picked).
2. *A new model shaped like the photos.* The photos show the same modern Formula 1 shape as the #88, so a new model
   would cost far more and look about the same at cutscene size.

Picked 1 (my call).

## Part 1: the Fuji Grand Prix

**The race.** `T('fuji', 'Fuji Grand Prix', 'Fuji', 'Lake Kawaguchi', 'JP', 80, 0.4, 0.15, 0.5, 'street')`. Suzuka
already has the name Japanese Grand Prix. Translations follow the existing pattern: 富士大獎賽 / 富士 / 河口湖 (zh),
富士GP / 富士 / 河口湖 (ja), 후지 그랑프리 / 후지 / 가와구치호 (ko). The numbers are starting values (my call):
80 laps make the usual 305 km on a 3.84 km lap, overtaking happens mostly on the bridge, rain is rare because winters
there are dry and clear, and a lakeside street circuit has walls and water close by, so safety cars are fairly likely.

**The calendar.** For careers on content version 6 or later that are not daily seasons, every Formula 1 season ends
at Fuji: `'fuji'` goes after the last round (Abu Dhabi), in `startSeason` next to the Hong Kong and Korea inserts.
Titles can be decided there, as the 1976 title was at Fuji. Nothing in the game assumes Abu Dhabi is last: the
decider event, "the last race of the year" and the Kai Tak envelope after the last race all read the calendar's
length. The F1 calendar becomes 26 rounds, 27 for a Korean driver once Korea is back.

**The lap.** The vote's option E, traced along real roads round the eastern bay of Lake Kawaguchi and over the
Kawaguchiko bridge: key `e` of `C:\Users\lmhnt\f1life\tmp\tokyogp-routes.json` (93 points as `[lon, lat]`, built by
`tmp/tokyo-routes.mjs`; `tmp/` is gitignored, so it exists only in the main checkout). It is 3.84 km once the walking
router's detours are cut. The file runs clockwise, which crosses the bridge heading north-east with Fuji behind;
the race runs anticlockwise instead, so soon after the start the bridge (555 m, the longest straight) points almost
straight at the summit (heading about 216°, Fuji at about 191°). The start/finish and the pit straight are on the
north shore, east of the bridge. The points go into `TRACED` in `tools/circuits.mjs` as `[lat, lon]`, start/finish
first, in the race direction, and the generated map goes into `js/data/circuits.js` marked as traced on
OpenStreetMap.

**On the race card.** A day race (not in the `NIGHT` set). When the Fuji race is wet, the card shows snow instead of
rain: a snow sky class and a "Snow" tag in place of "Wet". The race plays exactly like any wet race; only the words
and the sky change (my call).

**Around the race.**
- An announcement the first season Fuji is on the calendar: a milestone `fujigp`, "Formula 1 comes to Mt Fuji",
  about the last race of the year on the lake road, the bridge, and a snow-capped Fuji across the water, plus "And for
  you, it is a home race." for Japanese drivers. Like `hkgp`, but with the icon 🗻 rather than the flag:
  `pickCutscene` finds milestones by icon, and a Japanese driver's own milestones already use 🇯🇵.
- A race-day decision at Fuji, `fuji_gp` (phase `race`, `trackId === 'fuji'`), two choices in the style of `hk_gp`:
  one on composure (the crowd, the cold, the view) and one on racecraft (the tow down the bridge).
- Japanese drivers get a second home race: `home: ['japan', 'fuji']` for `JP` in `js/data/nations.js`, so the home
  crowd and the home win apply at Fuji too.
- An achievement, "Summit" 🗻: win the Fuji Grand Prix (my call).
- The trophy room engraves Fuji cups with the new map, as it does for every circuit.

**The announcement scene, `fujigp`.** Plays the first time Fuji is on a player's calendar (when `fujigp` is new in
`pickCutscene`, next to `hkgp`). A clear winter day at Lake Kawaguchi: Fuji fully snow-capped across the water, the
field streaming along the north shore past the pit building and a big roofed grandstand (the look of the photos),
then onto the bridge towards Fuji. The player's car is drawn with `playerCar(ctx)`, so #88 and #37 owners see their
own car. About 8 seconds, skippable, built from simple shapes like every scene. It can be opened on its own at
`#cutscene=fujigp`.

## Part 2: the #37 Fuji Edition

**How a player gets it.** Exactly the #88's way, with Fuji in place of Hong Kong:

1. Win the Fuji Grand Prix in Formula 1, in a career on content version 6 or later that is not a daily season or
   challenge (any difficulty, second-generation careers included). A Fuji win is `{ s: 'F1', t: 'fuji' }` in
   `career.cups`.
2. The race card of that win shows "Claim your #37", and so does the title screen while the saved career has an
   unclaimed Fuji win. Claiming happens outside the engine and never changes the career or its replay.
3. The claim sends the career so far and the browser's owner id. The server replays it up to the win, checks for the
   Fuji win, and hands out the next serial with compare-and-swap. One #37 per browser and one per win; at most two new
   #37s a day per connection. A browser can own both the #88 and the #37.
4. The full cutscene plays (below), then the serial and a share picture.
5. Offline or a server error: the claim waits and is offered again. An unclaimed win survives a new career or a
   backup replacing the save; backups carry the car.

**How many.** 3,776, one for each metre of Fuji's height.

**The counter (my call).** On 10 December, 41 of the 1,000 #88s had been claimed, and 10 to 25 people a day were
playing, so "3,7xx left" would sit there for years and make the game look empty. The serial is a metre of the mountain
instead, and the counter shows how far up the players have climbed together: the title line reads like
"#37 Fuji Edition · 42 of 3,776 m climbed", and the reveal and share picture say "car #0042 of 3,776: your metre of
Fuji", with a small Fuji outline marked at that height. If all 3,776 are ever claimed, the button says the summit has
been reached.

**What owning it does.**
- Every career started after the claim can run the #37. The career in progress keeps its own rules.
- A small Formula 1 edge in the dry, the same size as the #88's (`CAR88.dry`), so the two cars are equal in the dry.
  No wet bonus: that is the #88's thing.
- Its own feature, 明鏡止水 mode ("still water, clear mirror", the calm of the lake that mirrors Fuji) (my call):
  decisions taken in the car get calmer. Every choice that tests composure, in an event of the `race` or `kaitak`
  phase, gets +8 points of chance (the size of the Legend malus), under the same check as the dry edge (Formula 1,
  version 6, not a daily mode). Media, contract and life decisions are unchanged. The choice's ring shows the higher
  chance with a small 明鏡止水 tag. It adds no dice, so nothing else in the career moves.
- The race number 37 is offered by default (the player can change it).
- Daily seasons and challenges never get it. Leaderboard entries made with it carry a 37 badge.

**Owning both cars (my call).** A career runs one limited car or none, never two. When the browser owns at least one,
the driver builder shows a Car choice: each owned limited car, or the team's own car. It starts on the car claimed
most recently, so a player who owns only the #88 starts on the #88 and nothing changes unless they switch. The race
number default follows the choice (today it is 88 whenever `store.car88()` is set). A kid's career goes through the
same builder, so it gets the same choice.

**The look, from the user's photos.** Use the photos for the look; they are AI pictures, so don't copy their mistakes.
- White base.
- Pink sakura: ink-dark branches with five-petal blossoms and loose petals across the nose, the front-wing endplates
  and flaps, and the sidepods, thinning out towards the floor.
- Navy from the cockpit back over the engine cover and the tops of the sidepods, with a snow-capped Mt Fuji on the
  sidepod and engine cover: white snow with a jagged snow line on a blue mountain.
- Rear wing: navy endplates with 富士 in white brush strokes, and pink-red on the top and edges of the wing. Photo 3
  shows a faint wave pattern on the rear wing and around the airbox; it can be added if it reads well.
- 37 in navy on the nose, and on the top of the car for the race cards.
- Carbon halo and floor, as on the #88.
- Tyres with a red sidewall band and no lettering. The photos' tyre brand text is a real brand: leave it out.
- Leave out the trackside signs in the photos too: they imitate a real circuit's name.
- No Rising Sun rays, no red disc, no flag.
- 富士 comes from the same brush font as the #88's 香港 (Ma Shan Zheng, SIL Open Font License, already on disk at
  `C:\Users\lmhnt\f1life\.claude\worktrees\hk88\tmp\fonts\MaShanZheng-Regular.ttf`, and it has 富 and 士), run
  through `tools/glyphs.mjs` into a glyph file. No new download is needed.
- The same livery on the top-down car on race cards (`carSvg`), on share pictures and in the career card.

**The full cutscene: the reveal, `car37`.** The three photos as one scene, about 12 to 15 seconds, skippable:
1. Cockpit (photo 1): the driver's view through the halo, gloves on the wheel, mirrors, the white sakura nose, down
   the Kawaguchiko bridge with Fuji dead ahead and the lake on both sides.
2. Chase (photo 2): low and alongside, the #37 at speed on the lakeside road with Fuji behind it, sakura petals and
   a few snowflakes swirling off the rear tyre.
3. Studio (photo 3): a dark room, one spotlight, the car turning slowly; the serial and the metre on Fuji appear.

It plays after a successful claim, like the #88's reveal. The #37 also replaces the player's car in every other
cutscene for #37 careers (`playerCar(ctx)`), in a light version for phones (half-size livery, plain materials), as
the #88 does. It can be opened on its own at `#cutscene=car37`.

**Server** (`netlify/lib/leaderboard.mjs`, same store as the #88).
- `POST ?claim=car37` with `{ setup, actions, owner }` and `GET ?board=car37` returning `{ board, total: 3776,
  issued, left }`, cached like the #88's. The #88's own URLs stay as they are; the builder may route them through the
  generic code as long as their replies don't change.
- One blob, `car37/claims`, with the same shape and rules as `car88/claims`: compare-and-swap, serials never reused,
  remove an abuser by marking, not deleting.
- A submitted career with `setup.car37` is accepted only if that serial and owner pair is in the #37 claims. Its
  public entry gets `car37: serial`.

**Engine and versions.**
- `CONTENT_VERSION` 6 covers both parts: the Fuji round and `setup.car37 = { serial, owner }`.
- `setup.car37` is valid only from version 6, never with a daily mode, and never together with `setup.car88`.
  Careers without it play as they would have without the car.
- The dry edge goes in `prepareRace` beside the #88's, and 明鏡止水 goes in `chanceOf`, both without new
  `r.next()` calls. The #37's numbers are frozen once shipped, like `CAR88`.
- Claims reuse `replayCareer(..., { partial: true })`.

**Screens and words.** Title screen: the #37 line and the claim offer, beside the #88's. Race card: the claim button
on an F1 win at Fuji, the snow sky, and the 明鏡止水 tag on the choices. Driver builder: the Car choice. Leaderboard
and career card: the 37 badge. All new text in English, Chinese (#37 富士限量版, 明鏡止水模式), Japanese
(#37 富士リミテッド, 明鏡止水モード) and Korean (#37 후지 에디션, 명경지수 모드). README: the Fuji round, the #37,
content version 6 and the new `#cutscene=` names.

## Known limits

- Only careers started after this goes live can race at Fuji, so the first #37s will take a full climb to Formula 1.
- "One per browser": clearing the browser and winning at Fuji again earns another serial. It costs a real Fuji win
  each time, which is fine for a free game (the #88 accepted the same).
- A #88 career still gets its wet bonus when it snows at Fuji.

## Left to the builder

The exact track numbers and the size of the 明鏡止水 bonus (tuned with a sampler like the #88's, keeping the bonus
visible on the choices without making composure decisions a sure thing), the exact start/finish point on the north
shore, the words of the announcement and the race-day decision, the layout and timing of both scenes and their phone
versions, the shape of the limited-cars table and the endpoint routing, the claim button and Car choice layout, and
how the counter is cached.
