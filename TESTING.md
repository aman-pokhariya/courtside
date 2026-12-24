# Testing Courtside Legends

## 1. Unit tests (no browser needed)

```bash
npm test
```

Runs every `tests/*.test.js` file with Node's built-in test runner.

| File | What it checks |
|---|---|
| `tests/scoring.test.js` | 3-point line matches the painted floor (arc + corners, both ends), shot zones, dunk range, green-window sizes, release grading, points |
| `tests/modes.test.js` | Shootaround, 60-Second Blitz, Three-Point Contest, Around the World: clock, streaks / on fire, money balls, game over, jumbotron text, record book |
| `tests/roster.test.js` | Every legend has complete, sane data (stats 0-100, colours, signature abilities) |
| `tests/characters.test.js`, `body.test.js` | The legend bodies built on the animated skeleton, one test per legend |
| `tests/humans.test.js` | The body files: complete and small, joints on the skeleton, faces at least 2 mm apart, eyes close fully when blinking |
| `tests/clothSim.test.js` | The cloth physics: falls, swings, settles, doesn't stretch, stays out of the body, and stays on its own side of the leg |
| `tests/clothes.test.js` | Plays the real running, sprinting and jumping animations: no skin may show through the clothes. For all legends and moves: `node src/game/characters/dev/pokeCheck.mjs` |
| `tests/publicUrl.test.js` | Every model and picture is loaded in a way that also works online, where the game lives in a folder (`/courtside/`) |
| `tests/frameClock.test.js` | Nothing in the game may restart the shared clock (that once made the game run 24% too slowly) |
| `tests/audio.test.js` | The sound effects and the event-to-sound bridge (written by the sounds work) |
| `tests/courtCamera.test.js`, `dribbleMotion.test.js`, `playerAnimations.test.js`, `shotRig.test.js` | Camera limits, dribble physics and the animated avatar rig (carried over from Courtside v1) |

Tests marked **TODO** document known bugs (see the bug list). They do not fail the run; once a bug is fixed, delete the `{ todo: ... }` option so the test guards it.

## 2. End-to-end tests (real browser)

These scripts drive Microsoft Edge through Playwright and save screenshots to `screenshots/` (git-ignored).

```bash
npx vite --port 5190 --strictPort --host 127.0.0.1   # terminal 1: the game
npm i -D playwright-core                  # once (or set PLAYWRIGHT_CORE to an existing install)
node scripts/e2e/gameplay.mjs             # terminal 2: plays a real game (about 1 minute)
node scripts/e2e/smoke.mjs                # terminal 2: clicks every menu, pause, restarts x3 for leaks
node scripts/e2e/probe-game.mjs           # optional: pings the page every second to catch freezes

npm run build && node scripts/e2e/online.mjs   # the finished build; needs no dev server (about 1.5 minutes)
```

Options: `BASE=http://127.0.0.1:5190` (which server to test), `HEADED=1` (watch it), `GPU=swiftshader` (software WebGL), `QUICK=1` (smoke: skip the restart loop), `MODE=blitz SECONDS=40` (probe).

- **gameplay.mjs**: title, pick Michael Jordan, 60-Second Blitz, 3-2-1 countdown, sprint at the rim and dunk, back off and take jump shots, FPS, pause, change mode, Three-Point Contest starts at rack 1.
- **smoke.mjs**: every menu screen, every legend card, W/A/S/D + Shift, shooting, the pause menu, stuck keys after pausing, Finish -> results screen, and 3 game restarts comparing memory and leftover canvases.
- **online.mjs**: serves `dist/` from a folder, like GitHub does, clicks through the menus and opens all ten venues with nothing cached. It fails on missing files, console errors and blank screens. `BASE=https://aman-pokhariya.github.io/courtside` checks the live site, `--only=menus,beach` runs just those parts, and `--slow=10` pretends to have a 10 Mbit/s connection.
- `gameplay.mjs` and `smoke.mjs` read the game state through the app's own modules. After a hot update, Vite serves the app `store.js?t=123`, a different copy from a plain `import('/src/game/state/store.js')`; `gameplay.mjs` looks up the exact URL in `performance.getEntriesByType('resource')` so it always talks to the same copy as the game.

## 3. Latest results (2026-12-24, version 2.2.1)

- `npm run build`: passes.
- `npm test`: **107 passed, 0 failed**.
- `smoke.mjs`: **29 of 29 checks passed**, 0 console errors.
- `gameplay.mjs`: **12 of 12 steps passed**, 0 console errors.
- `online.mjs`: **11 of 11 checks passed** (menus and ten venues). A first visit downloads 7 to 17 MB, depending on the venue.
- FPS: **62 to 75** (measured in 2.2.0: 1280 x 760, headless Edge, AMD Radeon integrated graphics, auto-detected quality).
- Only warnings: `THREE.Clock deprecated` (from React Three Fiber itself) and `X3595` (from the ambient-occlusion effect). Both are harmless.
- Don't edit files in `src/` while the browser tests run: the dev server reloads the page and the tests fail for no real reason.

## 4. Bug list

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
| 10 | UX note | Space pressed while the ball is still coming back / during a celebration is ignored silently (2 of 4 quick jump shots in the e2e did not fire). | `src/game/court/PlayerAndShot.jsx` | Optional: buffer the press and shoot as soon as the ball is back, or flash "Ball not ready". | Open (design) |
| 11 | UX note | White-kit legend cards (Iverson, Bird) have white text on a light background: hard to read. | `src/game/ui/CharacterSelect.jsx` | Add a dark text shadow or dark overlay on light kits. | Open |
| 12 | Low | Each game leaves about 0.9 MB of memory behind until the page is reloaded (on the dev server about 7 MB, because React Refresh keeps old games). Shared textures still list every old renderer. | shared textures (`useTexture`, `useGLTF`) | Idea: call `dispose()` on the shared textures when the game screen closes. | Open (small) |
| - | Info | During testing the machine ran low on memory (1-1.5 GB free with 4 agents + dev servers + browsers); one dev server died with "Committing semi space failed". Not a game bug. | - | - | - |
