# Testing Courtside Legends

## 1. Unit tests (no browser needed)

```bash
npm test
```

Runs every `tests/*.test.js` file with Node's built-in test runner. It takes about 10 seconds.

| File | What it checks |
|---|---|
| **Rules and computer players** | |
| `scoring.test.js` | 3-point line matches the painted floor (arc and corners, both ends), shot zones, dunk range, green window, points |
| `modes.test.js` | Shootaround, 60-Second Blitz, Three-Point Contest, Around the World: clock, streaks, money balls, game over, records |
| `horse.test.js` | H-O-R-S-E: letters, copying shots and layups, the last ten shots, whole games of computer against computer |
| `duel.test.js` | 1 on 1: check ball, points, taking the ball behind the arc, first to 11, whole games on every level |
| `threes.test.js` | 3 on 3 with street rules: shot clock, overtime, passing, switching players, helping in defence, whole games on every level |
| `nba.test.js` | 3 on 3 with NBA rules: fouls, free throws, quarters, lines, 3 seconds in the paint, goaltending, whole games on every level |
| `teams.test.js` | Teams are about equally strong and wear different colours |
| **Moves on the court** | |
| `court.test.js` | Shooting, misses, rebounds, dunks, running, and players who never stand inside each other |
| `moves.test.js` | The five layups at both hoops with every legend, fakes, step-backs, the recorded moves, and pictures at exactly the same moment |
| `defence.test.js` | Pressure on a shot, blocks, steals with and without the dot, rebounds, the defensive stance |
| `hands.test.js` | Changing hands, dodging a grab, layups with either hand |
| `controls.test.js` | What the mouse buttons do, how the mouse turns the view, first person, which hoop a shot goes to |
| `firstPerson.test.js` | In first person, the camera never cuts your arms or the ball open, and never shows your own neck |
| `obstacles.test.js` | Hoop supports are solid for players and balls |
| `footRig.test.js` | Shoes never go through the floor |
| `courtCamera.test.js`, `dribbleMotion.test.js`, `playerAnimations.test.js`, `shotRig.test.js` | Camera limits, dribbling, the animations and the shooting pose |
| **Bodies, clothes and crowd** | |
| `roster.test.js` | Every legend has complete, sane data (stats 0 to 100, colours, signature abilities) |
| `characters.test.js`, `body.test.js` | The bodies of the legends, built on the animated skeleton |
| `humans.test.js` | The body files: complete and small, joints on the skeleton, faces at least 2 mm apart, eyes close when blinking |
| `humanAssets.test.js` | The skin and hair of a legend you come back to are still there, and the memory of the others is freed |
| `clothSim.test.js` | The cloth physics: falls, swings, settles, doesn't stretch, stays out of the body and on its own side of the leg |
| `clothes.test.js` | Plays the real running, sprinting and jumping animations: no skin may show through the clothes. For all legends and moves: `node src/game/characters/dev/pokeCheck.mjs` |
| `hemBones.test.js` | The simpler clothes of the other players: they swing and come back |
| `steps.test.js` | Building a body in small pieces gives exactly the same body |
| `crowd.test.js` | Everybody sits on a seat with their feet on the floor, no sudden jumps, a dunk lifts most people off their seats |
| **Everything else** | |
| `store.test.js` | Screens, shortcut links, broken saves |
| `venues.test.js`, `pictures.test.js` | Eight venues with complete data, and exactly the pictures that they need |
| `hoopClock.test.js` | The digits of the clock above the arena's hoops |
| `publicUrl.test.js` | Every model and picture is loaded in a way that also works online, where the game lives in a folder (`/courtside/`) |
| `frameClock.test.js` | Nothing in the game may restart the shared clock (that once made the game run 24% too slowly) |
| `audio.test.js` | The sound effects, and which event makes which sound |

Tests marked **TODO** document known bugs (see the bug list). They do not fail the run; once a bug is fixed, delete the `{ todo: ... }` option so the test guards it.

## 2. End-to-end tests (real browser)

These scripts drive Microsoft Edge through Playwright and save screenshots to `screenshots/` (git-ignored).

```bash
npx vite --port 5190 --strictPort --host 127.0.0.1   # terminal 1: the game
npm i -D playwright-core                  # once (or set PLAYWRIGHT_CORE to an existing install)
node scripts/e2e/gameplay.mjs             # terminal 2: plays a real game (about 1 minute)
node scripts/e2e/smoke.mjs                # terminal 2: clicks every menu, pause, restarts x3 for leaks
node scripts/e2e/versus.mjs               # terminal 2: H-O-R-S-E, 1 on 1 and 3 on 3 against the computer (about 4 minutes)
node scripts/e2e/probe-game.mjs           # optional: pings the page every second to catch freezes

# The finished build. These two need no dev server:
npm run build
node scripts/e2e/online.mjs               # opens everything the way a visitor gets it (about 1.5 minutes)
node scripts/e2e/memory.mjs               # three games on every court: what stays in memory? (about 2 minutes)
```

Options: `BASE=http://127.0.0.1:5190` (which server to test), `HEADED=1` (watch it), `GPU=swiftshader` (software WebGL), `QUICK=1` (smoke: skip the restart loop), `MODE=blitz SECONDS=40` (probe).

- **gameplay.mjs**: title, pick Michael Jordan, 60-Second Blitz, 3-2-1 countdown, sprint at the rim and dunk, back off and take jump shots, FPS, pause, change mode, Three-Point Contest starts at rack 1.
- **smoke.mjs**: every menu screen, every legend card, W/A/S/D + Shift, shooting, the pause menu, stuck keys after pausing, nothing in front of the hoop at three screen sizes, Finish in the pause menu -> results screen, and 3 game restarts comparing memory and leftover canvases.
- **versus.mjs**: goes through the menus, picks an opponent and a level, plays the first turns, jumps close to the end of the game and checks the results. Its parts can run alone: `horse`, `one-on-one`, `mouse` (both buttons, the dot, first person), `three-on-three` (street rules), `nba` (fouls, free throws, quarters), `phone` and `phone-teams`.
- During a game the mouse belongs to the page, also in a test. A click on the picture is a shot then, and buttons can only be clicked after `Escape`.
- **memory.mjs**: plays three short games on every court and counts what the browser still holds afterwards. `node scripts/e2e/memory.mjs arena gym` checks only these two.
- **online.mjs**: serves `dist/` from a folder, like GitHub does, clicks through the menus and opens all eight venues with nothing cached. It fails on missing files, console errors and blank screens. `BASE=https://aman-pokhariya.github.io/courtside` checks the live site, `--only=menus,beach` runs just those parts, and `--slow=10` pretends to have a 10 Mbit/s connection.
- `gameplay.mjs`, `smoke.mjs` and `versus.mjs` read the game state through the app's own modules. After a hot update, Vite serves the app `store.js?t=123`, a different copy from a plain `import('/src/game/state/store.js')`; `gameplay.mjs` looks up the exact URL in `performance.getEntriesByType('resource')` so it always talks to the same copy as the game.

## 3. Test pages

With `npm run dev` running, these pages show one thing at a time:

| Page (after `http://localhost:5190`) | What it shows |
|---|---|
| `/src/game/characters/dev/moves.html` | Every move as a film strip, for one legend. It also says how deep the shoes go into the floor |
| `/src/game/characters/dev/harness.html?lineup=curry,jordan,kobe` | Legends side by side |
| `/src/game/crowd/dev/crowd.html` | The people of the crowd, close up |

## 4. Latest results (2026-12-25, version 2.4.1)

- `npm run build`: passes.
- `npm test`: **270 passed, 0 failed**.
- `smoke.mjs`: **32 of 32 checks passed**, 0 console errors.
- `gameplay.mjs`: **15 of 15 steps passed**, 0 console errors.
- `versus.mjs`: **70 of 70 checks passed** (11 for H-O-R-S-E, 12 for 1 on 1, 11 for the mouse, 14 for 3 on 3 with street rules, 10 with NBA rules, 12 on a phone).
- `online.mjs`: **9 of 9 checks passed** (menus and eight venues). A first visit downloads 3.6 to 5.3 MB, depending on the venue.
- `memory.mjs`: **8 of 8 courts** let go of everything.
- FPS on Medium: 45 in the arena with 1 on 1, 49 in first person, 48 with 3 on 3, 54 in the gym with 3 on 3 (1280 x 720, headless Edge, AMD Radeon integrated graphics, one browser alone).
- Only warnings: `THREE.Clock deprecated` (from React Three Fiber itself) and `X3595` (from the ambient-occlusion effect). Both are harmless.
- Don't edit files in `src/` while the browser tests run: the dev server reloads the page and the tests fail for no real reason.
- Don't start more than two browser tests at once: with several 3D pictures at the same time, the graphics card gets too slow and tests run out of time.

## 5. Bug list

`GameScreen.jsx` and `PlayerAndShot.jsx` were split up in 2.3.0. Their code is now in `src/game/match/` and `src/game/play/`.

| # | Severity | Bug | Where | Fix | Status |
|---|---|---|---|---|---|
| 0 | **High** | Results screen never appeared on a new record (incl. the first game of every mode): the game-over effect depended on `records`, so saving the record re-ran it and its cleanup cancelled the results timer. | `src/game/GameScreen.jsx` | Effect now depends only on `modeState.over` and reads the old record with `store.get()`. | Fixed |
| 1 | Medium | Around the World kept the slowest time as the record (lower is better). | `src/game/state/store.js` `submitScore` | New `lowerIsBetter` parameter. Test: `modes.test.js`. | Fixed |
| 2 | Low | Three-Point Contest rings reached 0.4 m inside the arc (easier mid-range window). | `src/game/modes/modes.js` | Racks moved out 0.5 m, rings shrunk to `RACK_RADIUS = 0.75`. Test: ring fully behind the arc. | Fixed |
| 3 | Low | A full-court shot at the far hoop was graded as a mid-range 2. | `src/game/modes/scoring.js` `isThreePointer` | Now takes the target rim's z. Test: far-hoop heave is a three. | Fixed |
| 4 | Low | `game:buzzer` fired twice in dev (emitted inside a StrictMode state updater). | `src/game/GameScreen.jsx` | Emitted outside the updater. | Fixed |
| 5 | Low (perf) | `activeSpot` was a new object every 100 ms clock tick. | `src/game/GameScreen.jsx` | Memo on mode / rack / ball / spot / over. | Fixed |
| 6 | Cosmetic | Warning `PCFSoftShadowMap has been removed` (three r187). | `src/game/characters/CharacterPreview.jsx` | `shadows="percentage"`. | Fixed |
| 7 | Cosmetic | `formatClock(9.97)` showed `10.0`. | `src/game/modes/modes.js` | Floors under 10 s. Test added. | Fixed |
| 8 | Text | Contest rules said "Perfect score: 30" but Larry Bird makes it 35. | `src/game/modes/modes.js` | Rules mention 35 with Larry Bird. | Fixed |
| 9 | Low (perf) | 28 FPS with the arena alone on integrated graphics. | quality presets | First-launch auto-detect (integrated GPU -> Medium) + in-game FPS hint; now 57 FPS. | Fixed |
| 10 | UX note | Space pressed while the ball is still coming back / during a celebration is ignored silently (2 of 4 quick jump shots in the e2e did not fire). | `src/game/court/PlayerAndShot.jsx` | The game remembers the press and shoots as soon as the ball is back. Test: `court.test.js`. | Fixed in 2.3.0 |
| 11 | UX note | White-kit legend cards (Iverson, Bird) have white text on a light background: hard to read. | `src/game/ui/CharacterSelect.jsx` | Darker background behind the text on white kits. | Fixed in 2.3.0 |
| 12 | Low | Each game leaves about 0.9 MB of memory behind until the page is reloaded (on the dev server about 7 MB, because React Refresh keeps old games). Shared textures still list every old renderer. | shared textures (`useTexture`, `useGLTF`) | Three materials in the arena and the gym, and the pictures of a court, are now released with `dispose()`. About 0.3 MB per game is left. Test: `memory.mjs`. | Fixed in 2.3.0 |
| 13 | Low | Shoes sank into the floor in crouches, jumps and landings. | `src/game/court/` | `footRig.js` lifts the foot and bends the knee. Test: `footRig.test.js`. | Fixed in 2.3.0 |
| 14 | Cosmetic | Rain and snow right in front of the camera showed as thick white bars and balls. | `NeonVenue.jsx`, `SnowVenue.jsx` | Drops and flakes fade out close to the camera. | Fixed in 2.3.0 |
| 15 | Text | "On fire" promised bonus points in every mode, but only the Blitz gives them. | `src/game/effects/ScreenFx.jsx` | The text now says what you get in this mode. | Fixed in 2.3.0 |
| 16 | **High** | A game against others could hang forever: somebody grabbed the ball between letting go of the shoot button and the ball leaving the hand, and the game kept waiting for that shot. Nobody could pick up the ball any more. | `src/game/play/Court.js`, `src/game/play/Ball.js` | A ball that is grabbed ends the shot. Test: `defence.test.js`. | Fixed in 2.4.0 |
| 17 | Medium | Two pictures at exactly the same moment during a layup (browsers may round their clock) gave a speed of 0 / 0, and the picture stayed black for the rest of the game. | `src/game/play/Court.js` | A step of 0 seconds is skipped. Test: `moves.test.js`. | Fixed in 2.4.0 |
| 18 | Medium | In Shootaround and the Blitz the first shot went to the hoop behind you, because you started closer to that one. | `src/game/court/courtConfig.js`, `src/game/play/space.js` | You start closer to the hoop you see, and around the middle of the court a shot goes to the hoop you look at. Test: `controls.test.js`. | Fixed in 2.4.0 |
| 19 | Low | Jump pressed again in the air after a shot: the player popped up a second time after landing. | `src/game/play/Court.js` | Jumping needs both feet on the floor. Test: `defence.test.js`. | Fixed in 2.4.0 |
| 20 | Cosmetic | The clock above the arena's hoops always said 24. | `src/game/venues/shared/Hoop.jsx` | It shows the clock or the points of the game. Test: `hoopClock.test.js`. | Fixed in 2.4.0 |
| 21 | Cosmetic | Two big messages at once ("SLAM DUNK!" and "ON FIRE!") covered each other. | `src/game/effects/ScreenFx.jsx` | Each has a line of its own. | Fixed in 2.4.0 |
| 22 | **High** | With High or Ultra graphics, big black boxes flashed up, mostly when a player stood behind the glass of the hoop. A number just below 0 in the skin shader gave a pixel that isn't a number, and the glow and the shiny floor spread it. | `src/game/characters/human/skinMaterial.js` | The numbers from the body file are kept between 0 and 1. Test: `humans.test.js`. | Fixed in 2.4.1 |
| 23 | Medium | In first person, your own arms and the ball were cut open or invisible in shots, layups and dunks, because they came closer than the camera can see. | `src/game/play/FollowCamera.js` | The view moves up to the top of the head until the shot is over. Test: `firstPerson.test.js`. | Fixed in 2.4.1 |
| 24 | Cosmetic | The picture of the park in the menu still showed Larry Bird. | `public/venues/*/thumb.jpg` | All eight pictures are new. | Fixed in 2.4.1 |
| 25 | **High** | A legend could come back with black skin and no hair (menu: 1, 2, 3, 1). The pictures were thrown away while the next model was about to use them. | `src/game/characters/human/humanAssets.js` | Pictures that somebody asked for in the last 10 seconds stay. Test: `humanAssets.test.js`. | Fixed in 2.4.1 |
| 26 | **High** | A layup that was still in the hands at the whistle or the final buzzer counted. | `src/game/match/halfCourt.js` | It counts nothing. Test: `threes.test.js`. | Fixed in 2.4.1 |
| 27 | Medium | NBA rules: too late for the last free throw, and the shooter kept the ball. Old seconds in the paint gave a wrong "3 SECONDS". | `src/game/match/nba.js` | The other team gets the ball, and the seconds start again when the ball changes sides. Tests: `nba.test.js`. | Fixed in 2.4.1 |
| 28 | Medium | 1 on 1 hung when the ball lay in the very corner. Overtime didn't stop a shot that somebody was holding, and a grab that began before a whistle still took the ball. | `src/game/play/Court.js`, `src/game/match/threes.js` | A ball on the floor can be picked up from a bit further away, overtime stops the shot, and after a whistle nobody can take the ball. Tests: `duel.test.js`, `threes.test.js`. | Fixed in 2.4.1 |
| 29 | Medium | The dot was green while an opponent went up for a layup, and the grab was a foul. | `src/game/play/Court.js` | It's orange then. Test: `defence.test.js`. | Fixed in 2.4.1 |
| 30 | Medium | A pause turned the view to the hoop, and the shoot button stayed pressed. | `src/game/play/FollowCamera.js`, `src/game/play/Controls.js` | The view stands still, and all buttons are let go. Tests: `controls.test.js`. | Fixed in 2.4.1 |
| 31 | Low | First person: an arm came to 4.9 cm from the eyes in a rebound. Broadcast and Sky Cam stayed tilted. The red mark was on the wrong side when you ran toward the camera. Keys held during the countdown got lost. | `src/game/play/`, `src/game/ui/AimDot.jsx` | All four corrected. Tests: `firstPerson.test.js`, `controls.test.js`, `defence.test.js`. | Fixed in 2.4.1 |
| 32 | Medium | The fans groaned when the opponent missed, and cheered fully for the opponent's dunks. | `src/game/audio/eventBridge.js` | They're on your side. Test: `audio.test.js`. | Fixed in 2.4.1 |
| 33 | Medium | Text on buttons had the wrong size and colour, and Enter pressed more than the button you were on. | `src/index.css`, `src/game/ui/` | The line that beat Tailwind's classes is gone, and the menus leave Enter to the button. | Fixed in 2.4.1 |
| 34 | Low | Phones: messages about the key `R`, a player who ran on after a restart, and the page under the notch of an iPhone (not tested on a real iPhone). | `src/game/ui/`, `index.html` | All three corrected. | Fixed in 2.4.1 |
| 35 | Low | Foot shadows stayed at centre court after a change to or from Low graphics. The trail of the ball was shorter on fast screens. | `src/game/graphics/ContactShadows.jsx`, `src/game/effects/EffectsLayer.jsx` | The shadows look for the new feet, and the trail counts time instead of pictures. | Fixed in 2.4.1 |
| 36 | Low | From Medium to Low graphics during a game: jagged edges until you leave the game. | `src/game/graphics/quality.js` | A fix would have to build the whole picture again. | Open |
| - | Info | During testing the machine ran low on memory (1-1.5 GB free with 4 agents + dev servers + browsers); one dev server died with "Committing semi space failed". Not a game bug. | - | - | - |
