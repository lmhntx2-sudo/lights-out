# Lights Out choice cutscenes

Handoff for a bot that builds this game. Credit only Lights Out / @lightouthk. Do not add a personal name to code, comments, or credits.

This folder is the whole brief. The two scenes already play in the game. Do not rebuild the cutscene player. Do not change odds, results, saves, or RNG. Do not merge this branch and do not deploy it.

Live game: https://lights-out-racing.netlify.app/
This work: branch `cursor/choice-cutscenes-8073`.

## What the two scenes do

Both are real-time low-poly three.js scenes in the existing player: letterbox bars, caption, Skip. No video. Loaded with the other scenes on the first play (`import('../scenes/index.js')` from `js/ui/cutscene.js`).

1. **`envelope`** — the Kai Tak invitation. A hotel room after midnight. A black envelope and a key card on the bed, red and cyan light through the blinds, then the window: Kowloon lights and the old runway as a line of lamps. The envelope flips to show the pencil line, then the picture fades out. It plays **before** the player can choose.
2. **`hkgpchoice`** — the Hong Kong Grand Prix call at Central. The same harbour night as the milestone scene `hkgp` (Ferris wheel, Convention Centre, grandstand, Kowloon), with new cameras. It plays **after** the player has chosen, and the camera depends on which option and whether it worked.

One scene per button press. Milestone scenes are checked first. A world title on the same press as the envelope still plays `title`. Going to Kai Tak still plays the existing runway scene `kaitak` ("Kai Tak after dark"). The first time Formula 1 comes to Hong Kong still plays `hkgp` once ("Formula 1 comes to Hong Kong").

## Files

Added:

| Path | Role |
| --- | --- |
| `js/scenes/choices.js` | `envelope`. Hotel room. About 3.4 KB gzipped. |
| `js/ui/choice-preview.js` | Localhost only. Drives a career to the decision and presses the real button. |

Changed:

| Path | What changed |
| --- | --- |
| `js/ui/cutscene-pick.js` | `SCENES` includes `envelope` and `hkgpchoice`. `pickCutscene(s, before, fresh, resolved, moment)`. `quotedLine`, `previewCaption`. `decisionScene` runs only after every milestone check. |
| `js/ui/game.js` | `act()` records `pendId` before the engine call and passes `{ pendId, nowPending }`. A scene with `before: true` sets `app.view.holdChoice` so `renderDock` draws no choice buttons until `playCutscene` finishes. |
| `js/ui/cutscene.js` | Builder receives `{ ...ctx, branch, line }`. Reduced motion holds the caption frame. `previewCutscene` uses real captions and treats a mod starting with `88` as the #88 car. |
| `js/scenes/places.js` | `harbourNight` builds the Central set once. `hkgp` is unchanged in timing. `hkgpchoice` is the new cameras. `tribute` draws the number 88 as two separate 8s. |
| `js/scenes/index.js` | Spreads `js/scenes/choices.js` into `BUILDERS`. |
| `js/engine/story.js` | `eventCopy(id, c)` returns the current language's title, text, and each choice's label, ok, and ko. Read only. English `{ text, fx }` is unwrapped to the sentence. |
| `js/main.js` | Localhost hashes `#cutscene=` and `#choice=`. `?l=zh` (or `ja`, `ko`) sets the language for that preview and does not save it. |
| `tests/cutscene.test.js` | Captions in EN, 繁中, JA, KO. Title still beats the envelope. `hk_gp` has no scene until it is resolved. Builders exist. |
| `tests/kaitak.test.js` | A real career: envelope once, choice still open, then `kaitak` on "Go to Kai Tak". |
| `tests/hongkong.test.js` | `hkgpchoice` after the call. `hkgp` still once per career. |

`pickCutscene` is pure. It does not touch the engine, so a career replays the same with or without cutscenes.

## Triggers

`act()` in `js/ui/game.js` does this, in order:

1. `pendId = s.pending?.id` before `fn(s)`.
2. Run the engine.
3. `nowPending = s.pending?.id`.
4. `fresh` = feed entries added by this press. `resolved` = the feed card that was pending before the press (after `choose`, that card has `picked`, `ok`, and `out`).
5. `pickCutscene(s, before, fresh, resolved, { pendId, nowPending })`.
6. If the result has `before: true` and a decision is open, set `holdChoice` to that decision's feed `n` and render the dock empty.
7. `playCutscene`. When the promise settles, clear `holdChoice` and render the dock. Skip counts as settling.

Tests must pass the same fifth argument. Without it, decision scenes do not fire (milestones still do).

### `kaitak_invite` — before the choice — scene `envelope`

Fires when `nowPending === 'kaitak_invite'` and `pendId !== 'kaitak_invite'` (the invitation just appeared). The open event card in `fresh` supplies the words. If the title or the first quotation is missing, play nothing. Do not write a new sentence.

`before: true` is what hides the buttons. The card text is already in the feed, under the cutscene. After Skip or the end, the buttons are "Go to Kai Tak" and "Skip it this year" (繁中: 「去啟德」「今年先不去」).

The invitation is presented at the end of an F1 season when Kai Tak is open (`setup.kaitak`, or the driver has a world title). See `kaiTakInvited` in `js/engine/game.js`. It does not change the championship.

### `hk_gp` — after the choice — scene `hkgpchoice`

Fires when `pendId === 'hk_gp'` and `resolved.picked` is set and `resolved.out` is non-empty. Does not fire when the decision merely appears (`nowPending === 'hk_gp'` and nothing was resolved).

`branch` is `{ picked, ok }`:

| picked | ok | What the camera does |
| --- | --- | --- |
| 0 | true | "Feed off the harbour". Low behind the car, Ferris wheel above, then a wide pull. Fireworks. Crowd energy 1.15. Sounds: `go` at 0.4s, `go` at 1.15s, `win` at 3.6s. |
| 0 | false | Same option, the wall. Camera looks across the track. From 3.3s to 5.1s the car yaws and slides toward the city-side wall (z + 8.4). Sparks while it slides. Crowd still moves (energy 0.9). Sounds: `go` at 0.4s, `ko` at 4.3s. |
| 1 | true | "Use the long run along the waterfront". Camera low along the straight. The first rival starts closer, then falls back between 2.8s and 5.4s. Sounds: `go`, `go`, `go`. |
| 1 | false | Same option, the pass fails. The player drops back and the rival goes ahead over the same 2.8–5.4s window. Sounds: `go` at 0.4s, `ko` at 4.3s. |

The player's car is `playerCar(ctx)` inside `harbourNight` (the lead car, index 0). Rivals are `makeCar`. Do not add a second number decal on that car.

`ctx.car88` comes from `sceneContext` in `js/ui/cutscene.js`: true only when `car88On(s, 'F1')` and the career is in Formula 1. That is the #88 Hong Kong Edition (`setup.car88`, content version 5, not a daily season).

## Captions

Do not invent copy. The player reads the feed entry, which `present` / `resolve` already wrote in the active language.

`envelope`: kicker 🤫. Title = event title. Subtitle = `quotedLine(text)`, the first `「…」`, `"…"`, or `'…'` in the body (max 80 characters inside the quotes). That line is also `cut.line`, drawn on the back of the envelope.

| | Title | Subtitle |
| --- | --- | --- |
| en | A black envelope | 'Kai Tak. Midnight.' |
| zh | 黑色信封 | 「啟德。午夜。」 |
| ja | 黒い封筒 | 「啓徳。真夜中。」 |
| ko | 검은 봉투 | "카이탁. 자정." |

`hkgpchoice`: kicker 🇭🇰. Title = `resolved.choices[picked].label`. Subtitle = `resolved.out` (the ok or ko sentence). Strings below are what `eventCopy('hk_gp')` returns. The live game uses the same words.

English:

- Feed off the harbour — Every lap past the Ferris wheel, the noise from the waterfront gets louder. With the whole skyline behind you, it is the best you have ever driven.
- ko — You try to win it all on the first lap and brush the wall at the Convention Centre. They keep cheering anyway, which somehow makes it worse.
- Use the long run along the waterfront — The waterfront straight is the longest on the circuit. You sit in the tow, pull out late and dive past at the hairpin by the Convention Centre. Twice.
- ko — You pull out of the tow too early and run out of speed. Side by side into the hairpin, behind on the way out.

繁中:

- 借助海港的氣勢 — 每次經過摩天輪，海濱的歡呼聲就更響亮。整條天際線在你身後閃耀，這是你跑過最好的一場。
- ko — 你想在第一圈就定勝負，結果在會展旁擦到了牆。他們照樣繼續歡呼，這反而更難受。
- 利用海濱的長直路 — 海濱直路是全場最長的一段。你躲在尾流裡，最後一刻閃出，在會展旁的髮夾彎前切入超車。兩次。
- ko — 你太早閃出尾流，速度不夠。並排進髮夾彎，出彎時落在後面。

日本語:

- 港の熱気を力に変える — 観覧車の前を通るたびに、ハーバーフロントの歓声が大きくなる。背中には一面の夜景。今までで最高の走りだ。
- ko — 1周目で全部決めようとして、コンベンションセンターの脇でウォールをこすった。それでも歓声は止まらず、かえってつらい。
- 海沿いの長いストレートを使う — 海沿いのストレートはこのコースでいちばん長い。スリップストリームにつき、ぎりぎりで抜け出して、コンベンションセンター横のヘアピンで飛び込んでパス。それも2回。
- ko — スリップから出るのが早すぎて、伸びが足りなかった。並んでヘアピンに入り、立ち上がりでは後ろにいた。

한국어:

- 항구의 열기를 힘으로 바꾼다 — 대관람차 앞을 지날 때마다 하버프런트의 함성이 커진다. 등 뒤로 스카이라인 전체가 빛난다. 지금까지 중 최고의 주행이다.
- ko — 첫 랩에 모든 걸 끝내려다 컨벤션 센터 옆에서 벽을 긁었다. 그래도 함성은 계속된다. 그게 오히려 더 괴롭다.
- 해안을 따라 뻗은 긴 직선을 이용한다 — 해안 직선은 이 서킷에서 가장 길다. 슬립스트림에 붙어 있다가 늦게 빠져나와 컨벤션 센터 옆 헤어핀에서 파고들어 추월했다. 그것도 두 번.
- ko — 슬립스트림에서 너무 일찍 빠져나와 속도가 모자랐다. 나란히 헤어핀에 들어갔고, 빠져나올 때는 뒤에 있었다.

Source of the words: `js/engine/events.js` (English) and `js/engine/events.zh.js`, `events.ja.js`, `events.ko.js`. Confirm with `eventCopy` after `setLang`. The CSS caption uppercases the Latin title (`text-transform: uppercase`). CJK is unchanged.

## #88 livery

When `ctx.car88` is true, the player's car in a race scene is `playerCar(ctx)` from `js/scenes/hk88.js`: the red/gold bauhinia livery, not `makeCar` with a number painted on. `envelope` has no car.

The number 88 must never render as 6. An italic `fillText('88')` on a narrow canvas clips the second 8 into a 6. `tribute` in `js/scenes/places.js` (the tower in the Hong Kong skyline, which `harbourNight` uses) draws two upright `8` glyphs, each inside the face, font `900` Saira / Arial Black, not italic. Do not draw `"88"` as one italic string on a small texture. Do not mirror a single 8. The livery's own `number88` paints `88` on the large side and top canvases; leave that function alone and do not add another number on top of the mesh.

Preview mod: `88` or a flag starting with `88` (`88wall`, `88dive`) sets `car88: true` and `number: 88`.

## Skip, Escape, reduced motion

Unchanged player, plus one reduced-motion path in `playCutscene`:

- Skip button (`t('Skip')`: Skip / 跳過 / スキップ / 건너뛰기). Click, Escape, Enter, or Space skips. A click on the picture skips after 700ms.
- `prefers-reduced-motion: reduce`: one frame at `capAt`, letterbox and caption shown immediately (`.still`), then Skip or 4.5 seconds. CSS in `css/style.css` already drops cutscene transitions under reduced motion.
- Cutscenes play when `app.settings.cuts` is on, or when it is unset and `app.settings.anim !== 'off'`. Reduced motion defaults `anim` to `off`, so scenes stay off until the player turns cutscenes on.
- If three.js fails to load within 6 seconds, `playCutscene` returns false and the held buttons appear anyway.

## Size

Keep each new scene a few KB gzipped. No video, no model files, no new texture files. Build from `js/scenes/kit.js` (`cameraPath`, `makeSkyline`, `neonSign`, `playerCar`, `makePuffs`, `makeFireworks`).

Measured on this branch: `js/scenes/choices.js` is 3449 bytes gzipped. `hkgpchoice` reuses `harbourNight`, so it did not copy the harbour set. The `places.js` diff is about 2.6 KB gzipped.

## How to test and force a scene

Unit tests (no browser):

```bash
node --test tests/cutscene.test.js tests/kaitak.test.js tests/hongkong.test.js
```

`npm test` is the full suite. Decision scenes must not change replay hashes.

Browser, localhost only (`node tools/serve.mjs`, then http://localhost:5173). `#cutscene=` renders a still at `@seconds` and does not need a career. `#choice=` fast-forwards a real career and goes through `act()`.

| URL | What you get |
| --- | --- |
| `/#cutscene=envelope:HK@1.4` | Room, before the caption. |
| `/#cutscene=envelope:HK@3.4` | Window and the English caption. |
| `/?l=zh#cutscene=envelope:HK@3.4` | Same frame, 繁中. `l=ja` and `l=ko` work the same way. |
| `/#cutscene=hkgpchoice:HK:88@3.2` | Harbour, success, #88. |
| `/?l=zh#cutscene=hkgpchoice:HK:88@3.2` | Same, 繁中. |
| `/#cutscene=hkgpchoice:HK:88wall@4.6` | Wall, #88. |
| `/#cutscene=hkgpchoice:HK:88dive@4.0` | Waterfront pass, #88. |
| `/#cutscene=hkgpchoice:HK:behind@4.0` | Waterfront, the pass fails. |
| `/#choice=kaitak_invite` | Real press. Buttons hidden during the scene, then the two Kai Tak choices. |
| `/?l=zh#choice=kaitak_invite` | Same in 繁中. |
| `/#choice=hk_gp` | Real press on the first option. Outcome follows the dice. |
| `/#choice=hk_gp:88` | Same, career runs the #88. |

`#choice=` tries seeds `choice-<id>-0` … `23` with Kai Tak open and a Hong Kong driver, using the same offer ranking as the tests. It is not part of the shipping game.

Screenshots in `screenshots/` are those stills: room, English caption, Chinese caption, English #88 harbour, Chinese #88 harbour.

## Checklist before you add or change a scene

- [ ] Words come from `eventCopy` or the feed entry. No new sentences.
- [ ] EN, 繁中, JA, and KO all resolve. A test asserts the exact strings.
- [ ] `pickCutscene` stays pure. No `r.next()`, no writes to `s`.
- [ ] At most one scene per press. Milestones stay above `decisionScene`.
- [ ] A before-choice scene sets `before: true`. Buttons appear only after Skip or the end, including when the scene fails to load.
- [ ] An after-choice scene reads `resolved.picked`, `resolved.ok`, and `resolved.out`.
- [ ] The player's car is `playerCar(ctx)`. #88 never renders as 6.
- [ ] New file or delta gzips to a few KB. No video.
- [ ] Skip, Escape, Enter, Space, and reduced motion still work.
- [ ] Existing `hkgp` and `kaitak` milestones still fire once, with the same titles.
- [ ] `node --test tests/cutscene.test.js tests/kaitak.test.js tests/hongkong.test.js` passes.
- [ ] Localhost stills in English and 繁中, and one real `#choice=` press.

## How to add the next scene

Use this pattern. Do not start a second player.

1. Pick the moment from the ranked list below. Read the event with `eventCopy` in all four languages before writing a caption.
2. Add the id to `SCENES` in `js/ui/cutscene-pick.js`.
3. Export a builder `function name({ scene, camera }, ctx)` from `js/scenes/choices.js` (or reuse a set the way `hkgpchoice` reuses `harbourNight`). Return `{ duration, capAt, cues, update(t, dt) }`. Duration about 5.5–7.5 seconds. `capAt` about 2.4–3.2. `cues` are `[time, sound]` and the sound must already exist on `sfx` in `js/ui/sfx.js` (`light`, `go`, `win`, `ko`, `jet`).
4. Register it by exporting it from a module that `js/scenes/index.js` spreads into `BUILDERS`. The id must match `SCENES`.
5. Extend `decisionScene` (or, for the first F1 seat only, an `isNew('f1seat')` check **above** the decision block, next to the other milestones). Pass `before: true` only when the buttons must wait. Pass `branch` for an after-choice. Pass `line` only if the 3D scene draws the sentence.
6. Extend `previewCaption` and, if you need a new mod flag, `previewCutscene`.
7. If the scene shows the player car, call `playerCar(ctx)`.
8. Add tests that force the moment with a synthetic `fresh` / `resolved` / `moment`, plus one career test if the event is common. Assert the scene id, the real title, and that a bigger milestone on the same press still wins.
9. Shoot localhost stills in English and 繁中.

`moment` shape: `{ pendId, nowPending }`. Before-choice: `nowPending` is the new id and `pendId` is not. After-choice: `pendId` is the id and `resolved` is the answered card.

## Next scenes, in order

Do these one at a time. Pull every caption with `eventCopy` so JA and KO stay exact. The English below is the source in `js/engine/events.js`.

1. **`crash_moment` — after the choice.** "Over a bump the rear steps out at a hundred and seventy miles an hour. You have about a quarter of a second." Option 0 "Catch it with opposite lock": ok keeps it out of the wall, ko "Into the barrier. You're fine. The car is modern art." Option 1 "Both feet in and ride it out": ok rejoins, ko gravel. Wet swaps the opening to "On a wet kerb". Title is `{track}: lap {lap}`. Suggested id `snap`. About 5.5s. Branch on `picked` and `ok`. This event only appears when the race has already decided a crash (`dnfOnly`).

2. **`title_decider` and `last_lap` — after the choice.** Decider title is `{track}: the decider`. Text depends on `c.title.lead`. The attack option is "All in. Go for the win". The other label is "Play the percentages" when leading and "Stay calm, let it come to you" when behind. `last_lap` title is `{track}: final lap`. Options: "Send it into the last braking zone", "Use the slipstream on the straight", "Bring it home". One scene id can serve both if `branch` says which decision it was. Two cars, side by side. Do not fire both on one press.

3. **First F1 seat — on the milestone, not a decision id.** `pickOffer` sets `s.career.firsts.f1seat` and pushes a mile whose title is `t('You are a Formula 1 driver')` (繁中: 你是 F1 車手了). Trigger with `isNew('f1seat')` in `pickCutscene`, beside the other `isNew` checks, not inside `decisionScene`. Caption title and body are that mile's `title` and `text`. The same garage (pen, contract, team-colour car, or the #88 when `ctx.car88`) can also play after `poach` ("Sign a pre-contract for next year") and `extension` ("Sign the extension" / "Pen, paper, photo, handshake. Job security in Formula 1 is a rare and beautiful thing."). Those two are after-choice and only for the signing option (`picked === 0`). Do not play it for "Politely decline" or "Wait and test the market".

4. **`retire_talk` — after the choice, option 0 only.** Title "The question". Choosing "Announce next season will be your last" yields "A farewell season. Every race a goodbye." The other option ("When I stop being fast.") does not need this scene. The existing `retire` scene still plays when the career actually ends. Do not replace it.

5. **`rain_call` — after the choice, and only worth a scene when `ctx.car88` is on.** There is no separate typhoon mode. Signal 8 is the wet stat edge (`CAR88` in `js/engine/constants.js`). The on-screen name is `t('Signal 8')`: Signal 8 / 八號風球 / シグナル8 / 시그널 8. Options: "Box now for intermediates", "One more lap on slicks", "Do what the team says". Branch on `picked` and `ok`. If the career does not run the #88, do not add a rain cutscene yet.

Not next: sponsor and crypto choices, training, safety car. They are common, and the 2D card is enough. Keep to about one decision cutscene a season. These five are rarer than a safety car.

## Applying this work somewhere else

`choice-cutscenes.patch` is `git format-patch` from `main` through the commit that adds this folder (the feature, then the handoff). The commit that adds the patch file is not inside the patch, so `git am` does not try to create the patch from itself.

From a checkout of `main`:

```bash
git am docs/cutscenes/choice-cutscenes.patch
```

If you only have the zip, the patch is at `cutscenes/choice-cutscenes.patch` inside it. `git am` applies every commit in that file, including the screenshots and this README.
