# Changelog

## 2.4.1 — No more black boxes, and a better first person (2026-12-25)

1. **Black boxes in the picture.** With High or Ultra graphics, big black boxes could flash up for a moment, mostly when a player stood behind the glass of the hoop. The bug was in the game since version 2.2.0. Low and Medium never had it, because their hoops have simpler glass.
   - **Why it happened:** behind that glass, the graphics card works out several points per pixel. Right at the edge of an ear or a nostril, a number that should be 0 could then turn into something like -0.1. The skin shader worked out a power of it, and a power of a negative number isn't a number at all. The glow around bright lights and the shiny floor mix neighbouring pixels, so one broken pixel became a whole black box.
   - **The fix:** these numbers are kept between 0 and 1 before the shader uses them (`characters/human/skinMaterial.js`). A new test in `humans.test.js` checks that no line gets around it.
2. **First person cut your own arms open.** In shots, layups and dunks, your arms and the ball came closer to the eyes than the camera can see. So you looked into an open arm, or the ball was gone. Now the view moves up to the top of the head until the shot is over, and you see your hands, the ball and the hoop (`play/FollowCamera.js`). The new `firstPerson.test.js` plays these moves and measures the distance to the arms and the ball in every picture.
3. **New pictures of the courts in the menu.** The one of the park still showed Larry Bird, and all of them were older than the new players and the moving crowd. Now every court shows a different legend, and you see more of the place around it (`scripts/e2e/thumbs.mjs`).
4. **The sky of Skyline Rooftop** had a power of a negative number too, in the glow of the city at the horizon. Some graphics cards don't allow that, so it's written in another way now (`venues/rooftop/RooftopVenue.jsx`).

### Bug hunt through the whole game
The most serious ones first:

5. **A legend could come back with black skin and no hair**, for example after 1, 2, 3 and back to 1 in the legend menu. To save memory, the game throws away the pictures of legends who left the screen, and it threw away pictures that somebody was about to wear again (`characters/human/humanAssets.js`).
6. **A layup after the buzzer counted.** Whoever still held the ball at the whistle or at the end of the game could score, and even change the winner (`match/halfCourt.js`).
7. **NBA rules:** when you were too late for your last free throw, the other team should have got the ball, but the shooter kept it. And seconds in the paint from an earlier attack still counted, so "3 SECONDS" could come too early (`match/nba.js`).
8. **1 on 1 could hang** when the ball lay in the very corner of the court, where nobody could reach it (`play/Court.js`).
9. **Overtime in 3 on 3:** a shot that you were holding when the time ran out went on, and a 2-point shot could win at once. A grab that began just before a whistle could still take the ball, too (`match/threes.js`).
10. **The dot was green when a grab was a foul.** While somebody goes up for a layup or a dunk, it's orange now (`play/Court.js`).
11. **After a pause** in 1 on 1 and 3 on 3, you looked at the hoop instead of where you looked before, and a shoot button that you held before the pause still counted as pressed (`play/FollowCamera.js`, `play/Controls.js`).
12. **More for the camera and the mouse:** in first person, an arm came too close to the eyes in rebounds. In Broadcast and Sky Cam, the mouse tilted the view for good. The red mark beside the dot was on the wrong side when you ran toward the camera. Keys that you hold during the countdown count now.
13. **The fans** groaned when your opponent missed, and cheered for their dunks as loudly as for yours (`audio/eventBridge.js`).
14. **Buttons had the wrong colours and text sizes.** One line in `index.css` beat all the classes for text. SHOOT is easy to read now, and "Quit to title" is red.
15. **Enter in the menus:** on Settings, Records or Back it also started the game or went on to the next screen. Now it presses the button you're on.
16. **On phones,** the messages talked about the key `R` instead of the BALL button. After a restart, your player could run on alone. On an iPhone with a notch, the page no longer goes under the notch.
17. **Small ones:** the rival's foot shadows stayed at centre court when you changed the graphics to or from Low during a game. The trail of the ball was shorter on fast screens. The title page still said "ten courts". A Three-Point record above 30 is deleted, because only Larry Bird could get one.

Known and still open: when you change from Medium to Low graphics during a game, edges look jagged until you leave the game.

### Checked after the changes
- 270 of 270 unit tests pass (254 before), and the finished build works.
- With High graphics, a script looked for broken pixels in 231 pictures on each of the eight courts, and found none. Before the fix, 18 of 126 pictures of a 3 on 3 in the arena had some.
- First person: nothing is cut open in 18,896 pictures of shots, layups and dunks with all eight legends. Before the fix, it was 358 of 7,086 with three legends.
- Browser tests: `versus.mjs` 70 of 70, `gameplay.mjs` 15 of 15 and `smoke.mjs` 32 of 32, with no error in the console.

## 2.4.0 — Mouse, both hands and NBA rules (2026-12-25)

You now turn the view with the mouse, dribble with either hand, can play through your legend's eyes, and choose NBA rules in 3 on 3. The new controls are in the [README](README.md#how-to-play).

### Mouse and camera
1. **The mouse turns the view.** The game takes the mouse when you press Start, and `Esc` gives it back and pauses. The camera stands right behind your shoulder, and it stops in front of walls, fences and hoops instead of going through them (`play/Controls.js`, `play/FollowCamera.js`, `court/courtCamera.js`).
2. **Two buttons, two jobs.** With the ball, left shoots and right changes hands. In defence, left grabs at the ball and right jumps. All the keys still work.
3. **First person.** Press `V` to see the game through your player's eyes. The ball bounces a little higher and further in front of you there, so that you can see it. The game remembers the view you used last.
4. **Mouse speed** is a new slider in the settings.

### Both hands
5. **Change hands.** The right mouse button, `X`, or HAND on a phone takes the ball to the other side with a crossover, and you're a bit faster for a moment afterwards. If you go for a layup, you finish with the hand that has the ball (`court/dribbleMotion.js`, `play/moves/layup.js`).
6. **Defenders grab at one side.** They wind up first, and a red mark shows you where. Change hands in time, and they stumble while you run past. If you don't, they may take the ball (`play/moves/reach.js`).
7. **A dot in the middle of the screen.** In defence, put it on the ball and click, and the ball is yours, even while they dribble. The dot is green when it would work, and orange when their body is in the way (`ui/AimDot.jsx`, `play/defence.js`).
8. **The computer can do it too.** Your opponents change hands when you grab, keep the ball away from you and run past you on the free side. How well they do it depends on the level and on the legend (`match/handles.js`).
9. **Help if you want it.** With the setting "Change hands by itself when they grab", your player does it alone.

### 3 on 3 with NBA rules
10. **You choose the rules in the menu.** "Street rules" are the ones from version 2.3.0. "NBA rules" are new (`match/nba.js`).
11. **Points and time.** A basket counts 2 or 3, a free throw 1. There are four quarters, 24 seconds to shoot (14 after a rebound in attack), and overtime after a tie.
12. **Fouls.** It's a foul to hit the arm instead of the ball, to run or jump into somebody who shoots, and to run over a defender who stands still. After too many fouls in a quarter, every foul gives free throws.
13. **Free throws.** You shoot yours yourself, while the others line up beside the paint. Every legend has a new rating for them that follows the real career numbers: 91 for Steph Curry, 53 for Shaquille O'Neal.
14. **Losing the ball.** That happens when you step over a line, when you were the last to touch a ball that goes out, or after 3 seconds in the paint.
15. **Goaltending.** Touch a shot on its way down into the basket, and it counts.
16. **The computer players know the rules.** They stay away from the lines, brake in front of a shooter, and grab at the ball less often than on the street.

### Kyrie Irving
17. **Kyrie Irving replaces Larry Bird,** with a body, face, curly hair and beard made in the same way as those of the other seven (`scripts/humans/legends.mjs`). The ability is **Ankle Breaker**: the quickest change of hands in the game, defenders who fall for it need longer to recover, and layups have a bigger green window. The jersey says DALLAS.

### Courts
18. **Red Rock Canyon and Under the Bridge are gone,** with all of their code and pictures. That leaves eight courts.
19. **The clock above the arena's hoops works.** It used to say 24 all the time. In 3 on 3 it now shows the shot clock and the time left, in the Blitz and the Three-Point Contest the seconds, in 1 on 1 the score, and in Shootaround your points (`court/hoopClock.js`).

### Phones
20. **A HAND button,** and the buttons are in two rows now, so that all of them fit. On a short phone the camera looks further down, so that your player isn't behind the buttons.

### Bugs found on the way
21. **A game against others could hang forever.** If somebody grabbed the ball in the short moment between letting go of the shoot button and the ball leaving the hand, the game kept waiting for a shot that never came. Nobody could pick up the ball any more.
22. **A second hop.** If you pressed jump while you were still in the air after a shot, your player popped up again after landing.
23. **The first shot went the wrong way.** In Shootaround and the Blitz you started closer to the hoop behind you, so that's where your first shot went. Now you start closer to the one you see. Around the middle of the court, a shot goes to the hoop you look at.
24. **A black picture for the rest of the game.** That could happen during a layup, in browsers that round their clock: two pictures at exactly the same moment made the game divide by zero.
25. **Messages on top of each other.** "ON FIRE!" covered the message about your third basket in a row. Each one has its own line now.

### Files
26. **New:** `match/nba.js`, `match/handles.js`, `court/hoopClock.js`, `play/views.js`, `ui/AimDot.jsx`, and four files with tests.
27. **Removed:** `venues/canyon/`, `venues/bridge/` and their pictures, and the files for Larry Bird.

### Checked after the changes
- 254 of 254 unit tests pass (200 before), and the finished build works.
- Browser tests: `smoke.mjs` 32 of 32, `gameplay.mjs` 15 of 15, `versus.mjs` 70 of 70, `online.mjs` 9 of 9 and `memory.mjs` 8 of 8, with no errors in the console.
- The computer played whole games against itself with both kinds of rules on every level. None of them got stuck, and the scores stayed close.
- Every court was looked at from every view, also from the edges, where the camera has the least room.
- Frame rate on a PC with integrated AMD graphics, Medium: 45 frames per second in the arena with 1 on 1, 49 in first person, 48 with 3 on 3, and 54 in the gym with 3 on 3. That's about the same as before.

### Good to know
- These parts of the NBA rules are left out: travelling and double dribble (the game dribbles for you, so they can't happen), jump balls, timeouts and substitutes. 1 on 1 has no fouls.
- On a phone there is no dot. Whether STEAL works depends on both players and on where you stand.
- The old courts and Larry Bird are still in the git history, in version 2.3.0.
- All of this was tested in Microsoft Edge on one PC. Phones were only simulated.

## 2.3.0 — Play against others (2026-12-25)

Three new modes against the computer, new moves, much shorter loading, and real people in the stands. [HOW-THE-PLAYERS-WORK.md](HOW-THE-PLAYERS-WORK.md) explains the new technology in plain language.

### Games against others
1. **H-O-R-S-E.** Make a shot, and your opponent has to copy it from the same spot, or with the same layup. A missed copy costs a letter, and whoever has spelled HORSE loses. The last ten shots can't be used again, so one favourite shot isn't enough (`match/horse.js`).
2. **1 on 1.** Half court, first to 11, 1 point inside the arc and 2 outside. If you steal the ball or catch your opponent's miss, you take it behind the arc before you may shoot (`match/duel.js`).
3. **3 on 3.** The official 3x3 rules: first to 21 or ahead after 10 minutes, and 12 seconds to shoot. After a tie, whoever makes two more points first wins. There is a shorter game too, to 11 in 5 minutes. You always play whoever has the ball, and the computer plays your teammates (`match/threes.js`).
4. **Fair teams.** You pick your legend and the captain of the other team. Everybody else is mixed so that both teams are about equally strong and have somebody tall. One team wears white, the other one a colour (`match/teams.js`).
5. **Defence.** A defender in front of you makes the green zone of the shot meter smaller. When you defend, `Space` jumps to block a shot or catch a rebound, and `F` grabs at the ball. If you miss it, you're off balance for a moment (`play/defence.js`).
6. **Passing.** `E` passes to the teammate with the thin ring, but an opponent in between can catch the ball. In defence, `Q` gives you the teammate closest to the ball. Marks at the edge of the picture show teammates you can't see (`play/moves/pass.js`, `ui/EdgeMarks.jsx`).
7. **Easy, Medium and Hard.** The level decides how well your opponents shoot, how fast they react and run, and how often they steal and block. They also learn: a defender who has seen your fake a few times stops jumping at it (`match/brain.js`, `match/defender.js`).
8. **On a phone,** the buttons change with the game: SHOOT, FAKE and BACK when you attack, JUMP and STEAL when you defend, PASS and SWAP in 3 on 3 (`ui/TouchControls.jsx`).

### Moves
9. **Five layups:** finger roll, floater, euro step, reverse and power layup. The way you run at the rim decides which one you get (`play/moves/layup.js`).
10. **Fake and step-back.** `F` fakes a shot, and if you hold `Space`, you shoot right after it. `C` steps back, or to the side you steer to (`play/moves/fake.js`, `stepBack.js`).
11. **Movements of real people.** Layups, dunks, blocks and the defensive slide are recordings from the free motion capture library of Carnegie Mellon University (see `scripts/motion/README.md`).
12. **Shooting as soon as the ball arrives.** Pressing `Space` while the ball was still on its way to you used to do nothing. Now the shot starts when you catch it.

### Loading
13. **19 MB instead of 84 MB.** Pictures are saved as WebP or AVIF, a sky is two ordinary pictures instead of one huge file, and pictures that several courts use exist only once. The player file also had a body inside that nobody ever saw (2.6 MB, now 0.17 MB). `scripts/pictures/README.md` explains how it's done.
14. **Files arrive while you're in the menus.** The court opens behind the mode menu and stays there for the next game, so starting, restarting and changing the mode hardly need any loading (`GameStage.jsx`, `loading/ahead.js`).
15. **No throwaway court.** The game used to build a simple court first and replace it when the real one had arrived. That cost time and is gone.
16. **A loading screen** with a picture of the court, and a "Try again" button if the connection breaks (`ui/StageCurtain.jsx`).

    First visit with a simulated 30 Mbit/s connection, on Medium (the middle one of three tries):

    | | Before | Now |
    |---|---|---|
    | Park, through the menus: wait after you start a game | 9.1 s | 1.1 s |
    | Arena, through the menus: wait after you start a game | 7.6 s | 1.3 s |
    | Arena, with a direct link | 10.8 s | 7.0 s |
    | Park, with a direct link | 13.6 s | 8.5 s |
    | Downloaded for one game in the park | 14.2 MB | 5.1 MB |

### Screen
17. **A small scoreboard in the corner** replaces the wide one in the middle that often covered the hoop. It also has your shooting numbers and, in the Three-Point Contest, a dot for every ball (`ui/ScorePanel.jsx`).
18. **Clear buttons.** Camera, pause and Finish are dark with a light icon, so you see them on every court. The controls in the pause menu now show the buttons if you play on a phone (`ui/ControlsList.jsx`).

### The crowd
19. **Real 3D people instead of flat pictures** in the arena and the gym. There are 16 kinds of people: young and old, slim and heavy. They sit, lean forward, talk, clap, wave and put their hands on their heads. After a dunk, most of them jump up. About 3,600 people sit in the arena on Medium (`src/game/crowd/`).
20. **They cost almost nothing.** Every movement is worked out once, and after that the graphics card only looks it up. The arena runs as fast as before, and the whole crowd is a 0.33 MB download.
21. **Nobody hides the player.** People between the camera and your player become see-through.

### Bugs found on the way
22. **Old games stayed in memory.** After a game in the arena or the gym, the browser kept the complete 3D picture, because a few effects still held on to it. Browsers allow only about 16 of these at a time, so a long evening of games would have broken the picture. The new test `scripts/e2e/memory.mjs` checks every court for this.
23. **Shoes sank into the floor** by a few centimetres in deep crouches, jumps and landings. Now the foot stays on the floor and the knee bends a little more (`court/footRig.js`).
24. **Thick white bars in the rain, big white balls in the snow.** Drops and flakes right in front of the camera were drawn huge. They now fade out (`NeonVenue.jsx`, `SnowVenue.jsx`).
25. **A wrong promise on the screen.** "On fire" said "bonus points on every make" in every mode, but only the Blitz gives them. In the other modes you get a bigger green zone, and that's what it says now.
26. **"High" graphics were called "Recommended"** for everybody. The game chooses the right level for your PC by itself, so High now says "Fast PCs".
27. **The white legend cards** (Iverson and Bird) were hard to read. They have a darker background behind the text now.

### Files
28. **New folders:** `src/game/play/` (players, ball and moves), `src/game/match/` (the rules of every kind of game, and the computer players), `src/game/crowd/`, `src/game/loading/`, `scripts/motion/`, `scripts/pictures/` and `scripts/humans/crowd/`.
29. **Split up:** `GameScreen.jsx` and `court/PlayerAndShot.jsx` (1,000 lines) are now smaller files in `match/` and `play/`.
30. **Removed, no longer used:** `graphics/Crowd.jsx`, `graphics/PlayerGrounding.jsx`, `characters/avatarMaterials.js`, `venues/shared/VenueEnvironment.jsx`, `venues/shared/VenueFallback.jsx`, `scripts/reference/` and the big original pictures.

### Checked after the changes
- 200 of 200 unit tests pass (107 before), and the finished build works.
- Browser tests: `smoke.mjs` 32 of 32, `gameplay.mjs` 15 of 15, `versus.mjs` 47 of 47, `online.mjs` 11 of 11 and `memory.mjs` 10 of 10, with no errors in the console.
- The computer played hundreds of 1 on 1 and 3 on 3 games against itself on every level. None of them got stuck.
- Frame rate on a PC with integrated AMD graphics, Medium: 47 frames per second in the arena with 1 on 1, 48 with 3 on 3, and 55 in the gym with 3 on 3.

### Good to know
- 1 on 1 and 3 on 3 have no fouls and no free throws yet. 5 on 5 is planned.
- High is for fast PCs: on the same PC the arena runs at about 25 frames per second.
- In games against others, only your own player has the full cloth physics. The others wear simpler clothes that still swing (`characters/hemBones.js`). With the full physics for everybody, 3 on 3 ran at 21 frames per second. Now it's 56 on the same court.
- All of this was tested in Microsoft Edge on one PC. Phones were only simulated.

## 2.2.1 — Playable online (2026-12-24)

The game is online at [aman-pokhariya.github.io/courtside](https://aman-pokhariya.github.io/courtside/). It replaces the old portfolio page at that address.

1. **Publishes itself.** After every push to `main`, GitHub runs the unit tests, builds the game and puts it online (`.github/workflows/deploy.yml`). If something fails, the version that is online stays.
2. **Works in a folder of a website.** Models and pictures were loaded from addresses that start at the root of the site, such as `/models/player.glb`. Online the game lives in `/courtside/`, so none of them would have been found. All addresses now go through `publicUrl()` (`src/game/publicUrl.js`), and a new test finds any that don't.
3. **The countdown also waits for the player.** The "LOADING" message used to go away as soon as the venue was ready. On a first visit the player's model could take a few seconds longer, so the screen stayed black, and in a timed game the countdown was already running.
4. **Legend screen: a message instead of an empty stage.** While a legend downloads, the stage now says "Loading legend…". In a test, the longest freeze on a first visit went from 4.1 s to about 1.7 s, because the shaders are now compiled in the background (`characters/CharacterPreview.jsx`).
5. **Less waiting before a game.** On Medium quality and up, the browser also compiled shaders that only Low uses. Without them the arena is ready after about 10 s instead of 11.7 s on a first visit (average of three tries, integrated AMD graphics). Later visits are faster, because the browser keeps the files and shaders.
6. **Updates don't break an open game.** An update removes the old code files from the server. If you still have the game open and go to the next screen, the page now loads the new version by itself instead of staying blank (`src/main.jsx`).
7. **New check for the finished build:** `node scripts/e2e/online.mjs` opens the menus and all ten venues the way a visitor gets them, and can check the live site too (see [TESTING.md](TESTING.md)).

## 2.2.0 — New bodies, moving clothes, new faces (2026-12-23)

This version is about the characters. Until now the shorts were far too wide at the waist, the clothes didn't move, and the faces didn't look like the real players. These are the changes. [HOW-THE-PLAYERS-WORK.md](HOW-THE-PLAYERS-WORK.md) explains the technology in plain language.

### Clothes
1. **Shorts fit at the waist.** The waistband used to be as wide as the tops of both thighs: 41.6 cm across in one test, on a body that needs about 34 cm. It is now measured on each player's own body and sits half a centimetre outside it. That makes it 33 cm across for Iverson and 48 cm for Shaq. The legs still get wider towards the hem, like real basketball shorts (`characters/bodyDress.js`).
2. **Jersey and shorts are simulated cloth.** Gravity (9.81 m/s²), momentum and air resistance act on every point of the fabric. When a player starts, stops, turns or jumps, the clothes lag behind, swing past and settle. Arms push the fabric away, and it can't sink into the body. The waistband and shoulders are sewn on, and the hem of the shorts can swing up to 8 cm (`clothSim.js`, `clothRig.js`).
3. **Legs move the shorts from the inside.** Thighs and calves push the fabric, and every bit of it knows which side of the leg it belongs on. So the back of the shorts stays behind the leg even when the knee folds in a sprint, and no skin shows through from the front.
4. **New jersey.** It is cut from a real garment shape and draped over each body, with ribbed edges at the neck and arms. The front and back were flattened like a sewing pattern first, so numbers and names don't stretch.

### Bodies and faces
5. **New human bodies.** The old model's painted-over body is gone. Every legend now has a detailed human body with real hands, ears, eyelids and lips. Only the old skeleton and the sneakers were kept, so all animations still work.
6. **A different face for every legend.** Each face is a recipe of measured human shapes: jaw width, chin, nose, brow, cheekbones, lips, eye spacing and so on (`scripts/humans/legends.mjs`). Even the two most similar faces differ by 2.4 mm on average.
7. **Realistic skin.** Pores and creases come from free skin photos, and the colour is set for each legend. Nose and cheeks are warmer, eye sockets darker. Brows, stubble and beards are painted hair by hair. Light now shines slightly into the skin, which gives soft reddish shadow edges instead of a plastic look (`human/skinMaterial.js`).
8. **Living eyes.** The eyeballs have a clear bulge over a deeper iris, real lashes and wet highlights. Players blink and their eyes move a little (`human/eyes.js`).
9. **Real hair.** Short hair and beards are many thin see-through layers that add up to single hairs. Iverson has modelled braids, Bird has longer blond hair, and headbands are fitted to each head (`human/hair.js`, `human/headwear.js`).
10. **Face close-up.** The legend screen has a new "Face close-up" button (key `F`).

### Bugs found on the way
11. **The game ran about 24% slower than real time.** 18 places asked the 3D library for the time in a way that secretly restarted its stopwatch, so part of every frame was lost. Running, jumping and the shot meter were all too slow. They now match a real clock, and a new test keeps it that way. **The meter feels faster than before because of this.**
12. **The first shot froze the game for 0.3 s.** The browser needed that long to draw the shot meter's colour gradient for the first time. The bar now has one flat colour.
13. **You couldn't pick a legend on a phone held sideways.** The cards and the Play button were squeezed to nothing. Cards and preview now sit side by side, and on small screens the Play button is always visible (`ui/CharacterSelect.jsx`).

### Files
14. **New:** `scripts/humans/` (the tools that build the bodies, with a guide), `public/models/humans/` (the finished bodies, about 4 MB in all, with credits), `src/game/characters/human/`, `tests/humans.test.js`, `tests/clothes.test.js`, `tests/clothSim.test.js` and `tests/frameClock.test.js`.
15. **Removed, no longer used:** `legendHead.js`, `legendSkin.js`, `lookSurface.js`, `meshRefine.js`, `faceRegions.js`, `lookProfiles.js`, `legendBody.js`, `avatarParts.js` and their two tests.
16. **Now the main project.** The game was built in its own folder, `courtside-v2/`. It has now replaced the old portfolio in this repository. The [old version](https://github.com/aman-pokhariya/courtside/tree/ad744698f2b169b0653cb69069799490e074fd01) is still in the git history.
17. **The browser tests run on any PC.** The scripts looked for Playwright in a folder that only existed on one computer. Now `npm i -D playwright-core` is all they need (see [TESTING.md](TESTING.md)).

### Checked after the changes
- 105 of 105 unit tests pass, and the finished build works.
- Browser tests: 29 of 29 menu and screen checks and 12 of 12 gameplay checks pass, with no errors in the console. The game ran at 62 to 75 frames per second on a PC with integrated AMD graphics.
- A new test tool plays the real animations and looks for skin that shows through the clothes: `node src/game/characters/dev/pokeCheck.mjs`. In 400 checked moments (all eight legends standing, walking, running, sprinting and jumping), 0.2% of the skin points under the shorts were outside the fabric, mostly between the legs or in the fold of a bent knee, where you can't see them.
- The clothes cost about 3 ms per frame.

### Good to know
- The faces are hand-tuned tributes. No photos or 3D scans of the real players were used, so they are meant to be recognisable, not perfect copies.
- Small flaws that are left: Bird's moustache is a little faint, and there is a thin light line where the lips meet when you look very closely.
- Faces look dark in the arena when a player turns away from the lights.

## 2.1.1 — Bug hunt (2026-12-22)

A bug hunt through the whole game: every game mode, all ten venues at Low and Ultra quality (and some at Medium and High), phone and tablet screen sizes, and loading speed. These are the bugs that turned up and what was done about each.

### Game rules and clock
1. **The game kept running in a hidden tab.** Switching tabs or clicking into another window left the clock running. The game now pauses itself when the tab is hidden or the window loses focus (`GameScreen.jsx`).
2. **Browser freezes counted as game time.** If the browser froze for a few seconds (while loading, or on a busy PC), those seconds came off the game clock. The clock now ignores any gap longer than 0.25 s between ticks.
3. **Timed games started before the venue had loaded.** The 3-2-1 countdown ran while the venue was still being built, so the first seconds were lost to a frozen screen. The countdown now waits for the venue and shows "LOADING <VENUE>…" meanwhile. If a venue never reports ready, the game starts anyway after 50 s.
4. **False "Running at X fps" tips.** The frame-rate watcher measured during loading and suggested lower graphics for no reason. It now starts 1.5 s after the venue is ready and ignores single long frames.
5. **Wrong time format on the results screen.** Around the World times showed as "1:23s". They now show as seconds, for example "83.4s" (`ui/ResultsScreen.jsx`).
6. **Broken saves could break the game.** The saved legend, settings and records were used without checking. An unknown legend, an unknown quality level, a volume outside 0–1 or a record that isn't a number now falls back to the default (`state/store.js`).
7. **The ball could stop out of reach.** A loose ball could roll to a spot past where the player is allowed to walk. It now stops within reach (`court/PlayerAndShot.jsx`).
8. **Players walked through the hoop supports.** The arena's padded stanchions and the outdoor and street poles are now solid for the player and for loose balls. The new `court/obstacles.js` has its own tests.
9. **Holding Enter raced through every menu.** Key auto-repeat pressed Enter again on each new screen. The menus now ignore repeated key presses.

### Touch screens and small screens
10. **The SHOOT button could stick.** If your finger slid off the button before you lifted it, the meter kept running. The button now keeps track of the finger and always releases the shot.
11. **The joystick also turned the camera.** With two fingers down, moving the joystick rotated the view too. The camera drag now follows only the finger that started it.
12. **No controls on a phone held sideways.** On screens wider than 768 px (phones in landscape, tablets) the joystick and SHOOT button were hidden and keyboard help was shown instead. The touch controls now appear whenever a finger is the main pointer (`ui/GameHud.jsx`).
13. **The game screen was crowded on an upright phone:**
    - The pause and camera buttons covered the scoreboard's STREAK box, and the scoreboard hid the legend card.
    - The shot-info pill hid behind the joystick and SHOOT button.
    - The three-point rack tracker was wider than the screen.

    Now, under 640 px wide, the scoreboard sits below the buttons and leaves out the MODE box. The legend card shows its full name only from 1024 px; between 640 and 1024 px you see just the number badge. The shot meter and pill sit above the touch controls, and the rack dots are smaller.
14. **Keyboard help covered the shot meter** on screens 768 to 1024 px wide. It now shows from 1024 px.
15. **Screens cut off on short displays.** On a phone held sideways, the title screen lost its logo and the Records button off the edges, and the pause menu lost its bottom buttons. Both now scroll. The "Press Enter to play" hint is hidden on touch screens.

### Graphics
16. **Red Rock Canyon stripes, the real cause.** The fix in 2.1.0 (item 22) only helped a little. The court and the canyon ground were at exactly the same height, so the two surfaces flickered through each other (z-fighting), which showed as stripes from every camera. The ground now dips 6 cm under the court (`venues/canyon/canyonTerrain.js`).

### Loading speed
17. **The page froze while shaders compiled.** Every material needs a small graphics program (a shader) built for this PC's graphics chip, and the browser built them one at a time on the first frame. Red Rock Canyon needed about 80, so the page was frozen for 12.5 s of its 26 s load. The new `graphics/ShaderWarmup.jsx` pauses drawing for a moment and has the browser build all of a scene's shaders side by side. It runs three times: at game start, when the venue arrives, and when the legend's 3D model arrives. It also builds the second version of each shader that the glass backboard and the post-processing effects need. Load time on this PC (development server, Low quality, until the loading label clears):

    | Venue | Before | After |
    |---|---|---|
    | Red Rock Canyon | 25.9 s | 10.8–11.9 s |
    | Legends Arena | 18.0 s | 7.3 s |
    | Old School Gym | 15.4 s | 10.4 s |

    The time frozen on shaders at the canyon dropped from 12.5 s to 1.8 s.
18. **Faster textures.** The noise used to paint the canyon and beach textures runs about 3× faster with exactly the same result (checked on a million samples). The sand-drift paint on those courts also skips pixels where it would add nothing (`venues/beach/outdoorKit.js`).
19. **A throwaway stand-in player at every game start.** While the game checked that the 3D player model exists, it drew a simple stand-in figure and threw it away a moment later. The browser built its shaders for nothing and deleted them mid-build, which Chrome logged as warnings. The check now runs once per page load, and nothing is drawn while it runs (`court/HumanPlayer.jsx`).

### Tests
20. `scripts/e2e/gameplay.mjs` now handles a venue card that is already selected, and waits for the real "GO" (up to 30 s) instead of a fixed 4.2 s.
21. **Checked after the fixes:**
    - 84 unit tests pass and the production build works.
    - Smoke test: 29/29 steps, no console errors.
    - Gameplay test: 12/12 steps.
    - A phone and desktop layout check at 18 screen sizes in all four modes finds no overlapping HUD parts.
    - A script confirms that the player stops at the arena stanchion and that hiding the tab or leaving the window pauses the game.
    - Four venues were looked at on four different quality levels.

### Found but left as they are
- At High and Ultra, every venue logs the shader warning "X3595: gradient instruction used in a loop". It comes from the ambient-occlusion effect's shader on this graphics chip and changes nothing on screen.
- "THREE.Clock: This module has been deprecated" comes from the 3D library (react-three-fiber), not from the game.
- About 1.5 s of shader work still happens on the first frames. The graphics driver finishes part of it only when something is first drawn, and a web page can't do that ahead of time.
- From the Sky camera, Gully Court's overhead wires cross the view and Neon Rain's puddles look like dark patches.

## 2.1.0 — Realism pass and ten venues (2026-12-22)

The goals for this version: realistic graphics instead of cartoonish ones, visible and correct player shadows, players that look like real humans and NBA players, and about ten different places to play. These are the changes.

### Players: real humans instead of shape figures
1. **Real human body.** Every legend now uses the rigged human model in `public/models/player.glb` as the visible body: a real face, eyes, neck, hands and sneakers, moved by the same motion capture. The old figures built from spheres and capsules (the "alien" look) are gone; they are only kept as a fallback if the model fails to load. The model's flat "unlit" material was replaced with lit, physically based materials, including its normal map.
2. **Per-legend builds** (`characters/bodyBuild.js`). Bone scaling reshapes the skeleton without stretching the mesh. Shaq is huge and broad, Durant long and lean, Iverson slight, LeBron a broad "freight train", and height comes from the roster.
3. **A real basketball kit** (`characters/bodyLimbs.js`, `bodyTextures.js`, `bodyDress.js`):
   - The model's jeans are replaced by modelled legs, baggy shorts and socks, all bound to the same bones so they bend with every move.
   - Shorts have team colours, side panels, waistband, trim and a small number. Bird's are short, as in his era; the modern players' are knee-length.
   - Socks have ribbed cuffs and stripes. Iverson has an arm sleeve and some legends wear wristbands.
4. **Per-legend skin, face paint and jersey** (`characters/legendSkin.js`). The model's texture is repainted for each legend:
   - skin tone, hairline, buzz cut or cornrows, eyebrows, and beard, stubble, mustache or goatee;
   - a sleeveless jersey with front and back numbers, the city wordmark and trims (pinstripes for Shaq);
   - recoloured sneakers;
   - a roughness map for an oily T-zone, a matte jersey, shiny bald heads and glossy eyes.
5. **Per-legend heads** (`characters/legendHead.js`, `lookProfiles.js`):
   - Gentle face sculpting: jaw, cheekbones, chin, nose, lips, brow ridge, skull and face length.
   - Hair and beard volume; LeBron's and Iverson's headbands; Bird's blond mullet; Curry's mouthguard.
6. **Select-screen turntable** shows the new bodies under studio lighting. A dev page shows the whole roster side by side: `src/game/characters/dev/harness.html?lineup=curry,jordan,kobe,lebron,shaq,iverson,durant,bird`.

### Light, shadows and picture
7. **Sharp player shadows everywhere** (`venues/shared/VenueSun.jsx`):
   - The sun's shadow box follows the player and leans towards where the camera looks, so the player's and the ball's shadows are always crisp.
   - It moves in whole shadow-map pixels, so edges don't shimmer, and the bias is tuned to stop speckles on the skin and floor.
   - A "fixed" mode covers a whole area for venues with big static shadows, like the highway deck at Under the Bridge.
   - Shadow maps are 2048 px from Medium up and 4096 px on Ultra.
8. **Contact shadows** (`graphics/PlayerGrounding.jsx`), on every quality level, so players never look like they float:
   - a soft patch under the player;
   - one under each shoe that fades as the foot lifts;
   - one under the ball that grows and fades as it rises.
9. **Photographic post-processing** (`graphics/PostFx.jsx`):
   - AgX tone mapping with per-venue exposure.
   - Bloom only on real light sources, so there's no more glow on everything.
   - Vignette and SMAA anti-aliasing.
   - Ambient occlusion on High and Ultra.
10. **Real HDR photo lighting** (`venues/shared/VenueEnvironment.jsx`). Each venue's sky and reflections come from a real HDR photo, optionally projected onto the ground. The photo's sun is clamped so skin, leaves and paint don't blow out to white.
11. **Four kinds of hoop** (`venues/shared/Hoop.jsx`, `hoopParts.js`):
    - Hoop types:
      - NBA glass board on a padded stanchion, with LED edges and a shot clock;
      - school-gym glass hung from a ceiling truss;
      - an outdoor painted steel board on a gooseneck pole;
      - a battered, rusty street board.
    - Net types: nylon, swinging steel chain, torn or none.
    - Rim and backboard positions are unchanged, so shooting works the same everywhere.
12. **Ball** (`court/basketballSurface.js`, `BasketballMesh.jsx`): a more realistic pebbled-leather material.
13. **Court lines over any ground** (`venues/shared/CourtLines.jsx`, `courtLines.js`). Regulation lines, with wear and wet options, laid over hardwood, concrete, asphalt or tiles. They use exactly the same geometry as the scoring rules, which a unit test checks.

### Ten venues
14. **Venue system** (`venues/registry.js`, `VenueScene.jsx`, `venueLook.js`):
    - Each venue is its own file that downloads only when picked.
    - A plain stand-in court shows while it loads, or if it fails.
    - Each venue sets its own exposure and bloom.
15. **Venue select screen** (`ui/VenueSelect.jsx`):
    - The flow is now title → legend → **venue** → mode → game.
    - Ten cards with real screenshots, a random-venue button and keyboard control.
    - Your venue is remembered, and the pause and results screens have a "Venue" button.
16. **The venues** (sky photos and surface textures from Poly Haven, CC0; everything else is modelled in code):
    - **Legends Arena** (official NBA-style arena):
      - a real hardwood floor built from a wood photo, with painted keys, centre logo and apron wordmarks;
      - a crowd of 64 painted fan types (one draw call per stand) and an upper deck with an LED ribbon;
      - arena HDR lighting with overhead light strips.
    - **Sunset Beach** (sea-shore court): a sun-faded concrete court on the sand, rolling waves with foam and sun glitter, palm trees in the breeze, a boardwalk with string lights, beach houses, a lifeguard tower and umbrellas.
    - **Gully Court** (Indian street court):
      - a chowk of faded pastel buildings with balconies, tulsi pots, drying clothes, water tanks and tangled wires;
      - shop shutters with Hindi and English signboards, festive bulbs, an auto-rickshaw, scooters, a chai stall and a chalk cricket wicket on the wall;
      - a cracked concrete court with faded hand-painted lines and puddles.
      - Buildings dissolve when they block the camera.
    - **Skyline Rooftop**: a sport-tile court 30 floors up at night, with a real city skyline photo, hundreds of lit towers, the street grid glowing below, a glass railing, HVAC units, a water tower and floodlight masts.
    - **Neighbourhood Park**: green-and-red acrylic court, chain-link fence, big trees made from photographed leaves, grass, benches, lamps, a fountain and a playground.
    - **Old School Gym**: worn honey hardwood with maroon keys, block walls, wooden bleachers, championship banners (made-up schools), a wall scoreboard showing the live score, roof trusses and sunlight through high windows.
    - **Under the Bridge**:
      - a caged green-and-red asphalt court under a highway deck on concrete pillars;
      - original graffiti murals, puddles, sodium lamps and the deck's shadow across the court;
      - the deck and pillars dissolve when they would block the camera.
    - **Neon Rain**: wet asphalt that mirrors made-up neon signs (real reflections on High and Ultra), rain streaks, splash ripples, steam from vents, brick buildings with lit windows and fire escapes.
    - **Red Rock Canyon**: a dusty court on a sandstone mesa above a valley of red buttes, with boulders, sage scrub, a shade shelter and an afternoon desert sky.
    - **Alpine Court**: a cleared winter court with snow banks, snow-laden firs, a timber lodge with warm windows and a smoking chimney, snowy peaks and falling snow.
17. **Credits**: every downloaded asset is CC0 and listed in `public/venues/CREDITS.md`. All sign texts, school names and graffiti are made up.

### Tools, tests and fixes
18. **Shortcut links** jump straight into a game: `/?legend=jordan&venue=gully&autostart=shootaround&quality=high`.
19. **`scripts/dev/shot.mjs`** takes screenshots and measures FPS of any page. At most two browsers run at once across all tools, because this PC is short on memory.
20. **New test scripts**:
    - `scripts/e2e/venues.mjs` checks every venue for errors, missing files and FPS, and saves screenshots from several cameras.
    - `scripts/e2e/thumbs.mjs` makes the venue-card pictures.
    - The smoke and gameplay tests now include the venue step.
21. **Unit tests**: 79 pass, including new tests for the venue list, the court lines matching the scoring geometry, the store and the character body and look code.
22. **Fixed during testing**:
    - Parts of the picture (players, stands) turned pure white. The cause was the contrast and saturation grading effects, which were removed.
    - Ambient occlusion is now off on Medium, which took the arena from 31 to 45 FPS there.
    - **The Old School Gym crashed the graphics.** About 13 s after loading, Windows reset the GPU. After that the player looked like a chrome statue, the floor went black, and the roof beams cut across the view.
      - Cause: when painting the wood floor, a colour filter ran over the full wood photo once for each of about 620 floor tiles. All of that ran as one long burst of GPU work.
      - Fix: the filter now runs once, on a tile-sized copy (`venues/arena/HardwoodFloor.jsx`). The arena uses the same floor and now loads faster too.
    - Gym: the roof steel and lamps hide when the Sky camera rises above them, and the lamp glare on the floor is softer.
    - Red Rock Canyon: the court had stripes ("shadow acne") because the slab under it sat at exactly court height and shadowed it. The slab is now 2 cm lower. (This was only part of the cause: see 2.1.1, item 16.)
    - Fans close to the camera (when it swings over the stands) now fade out between 3 and 7 m in an even pattern, instead of as grainy noise right in front of the lens.
    - The venue-card pictures wait longer before the shot. The beach card used to show the plain stand-in court.
    - The smoke test now follows the select screen's real flow: a click previews a legend and "Play as" confirms it. All 29 steps pass, with no console errors.
23. **Measured performance** at Medium quality, 1280 × 720, Broadcast camera, on this PC's integrated AMD graphics, with no console errors in any venue:

    | Venue | FPS |
    |---|---|
    | Old School Gym | 133 |
    | Under the Bridge | 123 |
    | Sunset Beach | 112 |
    | Gully Court | 112 |
    | Skyline Rooftop | 111 |
    | Neon Rain | 111 |
    | Neighbourhood Park | 110 |
    | Alpine Court | 108 |
    | Legends Arena | 89 |
    | Red Rock Canyon | 88 |

    These come from a headless browser, which has no frame cap; a normal browser window caps at the screen's refresh rate, usually 60. Earlier runs, made while other heavy work was running on the PC, gave about half these numbers.


## 2.0.0 — Courtside Legends (2026-12-21)

Courtside v1 was a portfolio you could walk around as a 3D basketball court. Version 2 turns it into a real basketball game.

### Project
1. **New standalone project in `courtside-v2/`.** It's only the game: no Express server, no MongoDB, no admin dashboard and no portfolio content. `npm run build` makes a static site that any host can serve.
2. **Removed the portfolio parts**: project racks, hotspots, staff NPCs, waypoints and tour, project and blog modals, and every "AP / AMAN ARENA / portfolio" label.
3. **Game structure**: a small store for screens, settings and records (`state/store.js`), an event bus that lets sound, effects, crowd and lighting react to the game without importing each other (`state/events.js`), and per-frame shared data (`state/live.js`).

### Screens and flow
4. **Title screen** with an animated arena backdrop, Play, Settings, Controls and a Records board.
5. **Character select**: a roster of 8 legends, a 3D turntable of the selected player, rating bars (3PT, mid-range, inside, dunk, release, speed, handles), an overall rating, a signature ability and a short bio. It works with mouse or keyboard.
6. **Mode select**: four mode cards with rules and your record for each.
7. **Pause menu** (Esc / P): resume, restart, settings, controls, change legend, change mode, quit.
8. **Results screen**: final score, makes/shots, FG %, threes, perfect releases, best run, longest make and dunks, with a NEW RECORD banner and Play again / change legend / change mode buttons.
9. **Settings** saved in the browser: graphics quality, sound, music, volume, camera shake and in-game keyboard help.
10. **Automatic graphics quality on first launch**: laptops with integrated graphics start on Medium and dedicated GPUs on High. If the game runs under 32 fps on High or Ultra, it suggests lowering the quality.

### Gameplay
11. **Four game modes**:
    - **Shootaround**: free play, both hoops.
    - **60-Second Blitz**: +1 for perfect releases, double points when on fire.
    - **Three-Point Contest**: 5 racks of 5 balls; the last ball of each rack is a money ball.
    - **Around the World**: 7 spots, fastest time wins.

    Timed modes start with a 3-2-1-GO countdown, and a shot already in the air when the buzzer goes still counts (buzzer beater).
12. **New shot meter with a green window.** Its size depends on the legend's rating for that kind of shot and on where you stand (layup, paint, mid-range, three, logo range or half-court). A perfect release in the bright centre is always a swish.
13. **Realistic shot outcomes**: swish, make, rim-in (bounces on the rim and drops), rim-out, airball (short) and off the glass (long). The ball's flight shows exactly what happened.
14. **Three-point detection that matches the painted lines**, so a shot from behind the arc scores 3, and a shot from the other half of the court is always a three.
15. **Dunks**: press Space near the rim with a legend rated 55+ for dunking. The player jumps, slams, hangs on the rim and lands. Jordan can take off from much further out, and Shaq can shatter the backboard.
16. **Every legend plays differently**: height scales the body, speed changes how fast they move, and each has a signature ability:

    | Legend | Ability |
    |---|---|
    | Curry | Logo Range |
    | Jordan | Air Time |
    | Kobe | Mamba Mentality (clutch window) |
    | LeBron | Freight Train |
    | Shaq | Glass Breaker |
    | Iverson | Quick first step |
    | Durant | Unblockable mid-range |
    | Bird | 3-point money balls |
17. **On fire**: three makes in a row makes the green window bigger and sets the ball alight.
18. **Signature celebrations** after big shots, such as Curry's "night night" and Jordan's shrug.
19. **Ball handling**: in timed modes the ball comes straight back to you. In Shootaround you chase your own rebound or press R. Sneakers squeak on hard cuts and the dribble makes a sound.
20. **Camera**: four views (follow, broadcast, close, sky) on V, orbit with Q/E or the mouse, zoom with the wheel, a closer view while shooting or dunking, and screen shake on dunks (can be turned off).

### HUD
21. **TV-style scorebug**:
    - Mode, score or time, the game clock (it turns red in the last 10 s), and your streak with an on-fire flame.
    - FG % and your best score for the mode.
    - A rack tracker with money balls for the Three-Point Contest, and a spot tracker for Around the World.
22. **Live shot info** above the meter, for example "THREE · 8.4 m · 3 PTS" or "DUNK RANGE". After each shot the meter shows the release grade: PERFECT, GOOD, EARLY or LATE.
23. **Glowing shooting rings** on the floor for contest racks and spots. A gold orb marks the money ball.
24. **The jumbotron above centre court** shows your live score, clock and legend.
25. **Touch controls on phones**: a joystick, a SHOOT button and a recall button.

### The legends (characters agent)
26. **8 playable legends that look like the real players**: Steph Curry, Michael Jordan, Kobe Bryant, LeBron James, Shaquille O'Neal, Allen Iverson, Kevin Durant and Larry Bird. The old one-size-fits-all model is hidden. Its motion-captured skeleton still drives the idle, walk, run, dribble and shooting moves, but the body is now built from smooth 3D shapes on top of it.
27. **Body shape per player**: real height (Iverson 6'0" up to Shaq 7'1") and build. Shaq is huge and broad with wider shoulders and hips; Durant is long and slim; Curry and Iverson are small and quick.
28. **Faces and hair**: skin tone, eyes, brows, nose, lips, ears and cheekbones. Hair: Curry's curls, Jordan's and Shaq's shaved heads, Kobe's buzz cut, Iverson's cornrows, Bird's 80s mullet. Facial hair: light beard, stubble, thin moustache, moustache, goatee or full beard.
29. **Kits**: painted jerseys with the city wordmark and number on the front, and name and number on the back. Each has a V-neck and armhole trim; Shaq's has pinstripes. Shorts run from Bird's short 80s cut to Iverson's baggy ones. Socks come in different heights (Bird's striped tube socks) with two-tone shoes.
30. **Accessories**: headbands (LeBron, Iverson), arm sleeves (Kobe, Iverson), wristbands, Kobe's knee sleeve and Curry's mouthguard.
31. **Signature celebrations** that blend in and out: Curry "night-night", Jordan's shrug, Kobe's jaw-out, LeBron's flex, Shaq's shimmy, Iverson's ear-cup, Durant's reaper, Bird's finger-up. Knees tuck during dunks.
32. **A 3D turntable on the select screen** with studio lights and a rim light in the player's colour. You can drag it to rotate, and the legend shows off their celebration every few seconds. Taller legends really stand taller.
33. **Tall players dribble correctly**: the dribble rig was fixed so the crouch scales with height. All 8 bodies are checked by tests on the real skeleton.

### Graphics and lighting (graphics agent)
34. **Quality presets** (Low / Medium / High / Ultra) control screen sharpness, shadows, post-processing, floor reflections, crowd size, light beams, glass and film grain.
35. **Post-processing**:
    - Medium and up: bloom glow, AgX tone mapping, SMAA anti-aliasing and a vignette.
    - Ultra adds ambient occlusion, film grain and a slight lens fringe.
    - If a GPU can't run it, the game falls back safely instead of showing a black screen.
36. **Mirror-gloss hardwood** on High and Ultra reflects the lights, LED boards and crowd. Floor planks are now narrow maple strips.
37. **Rebranded court**: a "COURTSIDE LEGENDS" logo at centre court, royal-blue keys and wordmarks. The court lines are unchanged.
38. **Arena lighting**: visible light beams, cool blue rim lights and a darker bowl around a bright court. One tightly fitted shadow light keeps it fast.
39. **Hoops**: an LED strip around each backboard that flashes in the scorer's colours, a slimmer rim, a two-layer net that stretches on makes, and rim lights that flare.
40. **Arena atmosphere**:
    - Scrolling LED ribbon boards that strobe in team colours on makes.
    - A jumbotron that glows brighter on big plays.
    - About 1,300 animated fans who sway, stand and cheer with the crowd's hype, with phone flashes on Ultra.
41. **Backboard shatter**: when Shaq breaks the glass, the panel disappears for 4 seconds while the shards fall.
42. **Retired-number rafter banners** for every legend, and a new "LEGENDS" game ball.

### Sound and effects (sounds and effects agent)
43. **All sound is generated in code** (Web Audio), with no audio files:
    - Ball and court: hardwood bounces and dribbles, sneaker squeaks, release whoosh, net swish, rim clank, backboard thud, dunk with rim rattle.
    - Big moments: glass shatter, a perfect-release chime, an "on fire" roar, the arena buzzer, 3-2-1-GO beeps and horn, and a whistle.
44. **Crowd and music**: crowd noise that grows with hype, cheers with claps and whistles, groans on misses, a laid-back menu beat and a faster in-game track that crossfade, and an announcer voice for big moments using the browser's speech engine.
45. **3D effects**:
    - Ball trail: gold after a perfect release, fiery when you're on fire.
    - On fire: flames and embers around the ball.
    - Made shots: sparkles, confetti, a rim flash ring and floating "+2/+3" numbers.
    - Green ring on a perfect release.
    - Dunks: shockwave and dust, falling glass shards when the backboard breaks, and sparks on hard rim hits.
46. **On-screen callouts**:
    - Words: SWISH!, BANG!, FROM DOWNTOWN!, SLAM DUNK!, GLASS SHATTERED!, NEW RECORD!
    - ON FIRE banner with glowing edges, plus coloured screen-edge flashes.
    - Big 3-2-1-GO countdown, and confetti cannons for records.

### Testing (testing agent)
47. **Unit tests** (`npm test`) for scoring zones, three-point geometry, green windows, release grading, every mode's rules, records, the roster and the audio engine, plus the original animation-rig tests.
48. **End-to-end smoke test** (`scripts/e2e/smoke.mjs`): it clicks through every screen in Edge, moves, shoots and pauses, measures FPS, restarts 3 times to check for memory leaks, and saves screenshots. See [TESTING.md](TESTING.md).
49. **Bugs found by testing and fixed**:
    - The results screen never appeared after a new record.
    - Double buzzer in development.
    - Contest rings overlapped the arc.
    - Far-hoop threes were scored as twos.
    - The clock showed "10.0" at 9.97 s.
    - Around the World records kept the slowest time.
    - Extra re-renders 10 times a second.
    - A shot pressed while the ball was still coming back was ignored (now it fires as soon as you catch it).
    - Text on the white-jersey cards was hard to read.
    - A shadow warning in the 3D preview.
