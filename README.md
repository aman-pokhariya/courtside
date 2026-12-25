# Courtside Legends

### ▶ [Play it in your browser](https://aman-pokhariya.github.io/courtside/)

**A 3D basketball game that runs in your browser.** Pick a legend and a venue (an NBA arena, a beach at sunset, an Indian gully court and five more). Play **1 on 1**, **3 on 3** with NBA or street rules, or **H-O-R-S-E** against the computer, or chase records on your own. Hit the green on the shot meter, change hands, fake, step back, lay it in five different ways, dunk and drain logo threes. You can even play it in first person.

Courtside Legends is version 2 of Courtside, which started as my 3D basketball-court portfolio. The portfolio parts (projects, blog, admin dashboard, database) are gone; the [old version](https://github.com/aman-pokhariya/courtside/tree/ad744698f2b169b0653cb69069799490e074fd01) is still in the git history. What's left is a pure game that needs **no server and no database**: `npm run build` produces plain files that any static host can serve.

## Run it on your own computer

You need Node.js 22.12 or newer.

```bash
git clone https://github.com/aman-pokhariya/courtside.git
cd courtside
npm install        # first time only
npm run dev        # open http://localhost:5190
```

| Command | What it does |
|---|---|
| `npm run dev` | Starts the game with live reload on port 5190 |
| `npm run build` | Builds the game into `dist/` for hosting |
| `npm run preview` | Serves the built `dist/` folder on port 4190 |
| `npm test` | Runs the unit tests (rules, computer players, moves, clothes, crowd and more) |
| `node scripts/e2e/smoke.mjs` | One of five tests that play the game in a real browser. [TESTING.md](TESTING.md) explains them all |

## How to play

Press **Start**, and the game takes the mouse, like most 3D games do: moving it turns your view. `Esc` gives it back and pauses the game.

| Mouse | With the ball | In defence |
|---|---|---|
| Move | Look around | Look around: put the dot in the middle of the screen on the ball |
| Left button | **Shoot**: hold it, and let go while the needle is in the **green** window. The bright centre is a **perfect** release (always a swish) | **Grab at the ball.** With the dot on the ball, you take it |
| Right button | **Change hands** | **Jump**: block a shot or catch a rebound |
| Wheel | Camera closer or further away | The same |

| Key | Action |
|---|---|
| `W` `A` `S` `D` / arrows | Move (relative to the camera) |
| `Shift` | Sprint |
| `Space` | Shoot, or jump in defence |
| `X` | Change hands |
| `F` | Fake a shot. Keep `Space` or the left button down to shoot right after it. In defence: grab at the ball |
| `C` | Step back. Steer to a side for a side step |
| `E` | 3 on 3: pass to the teammate with the thin ring |
| `Q` | 3 on 3, in defence: play the teammate closest to the ball |
| `V` | Next view: follow, **first person**, close, broadcast, sky |
| `R` | On your own: get a loose ball back |
| `CapsLock` | Walk / run toggle |
| `Esc` / `P` | Pause menu (settings, restart, change legend, venue or mode) |

**At the rim.** Shoot while you run at it, and you get a layup. The way you come decides which one: finger roll, floater, euro step, reverse or power layup. With `Shift` it's a dunk (legends with a dunk rating of 55 or more).

**Keep the ball.** Before a defender grabs at it, a red mark shows on which side. Change hands in time, and they stumble while you run past them. If you'd rather not do that yourself, switch on "Change hands by itself when they grab" in the settings.

**Take the ball.** In defence, the dot in the middle of the screen tells you what a click would do:

| Dot | Meaning |
|---|---|
| Small and white | You're too far away |
| With a ring | Close enough: put the dot on the ball |
| Green | On the ball. Click now! |
| Orange | On the ball, but their body is in the way. With NBA rules, that's a foul |

If you miss, you're off balance for a moment.

**On a phone or tablet,** you get a joystick and buttons for all of this. There is no dot: whether STEAL works depends on both players and on where you stand.

**The green window** is different for every legend and every spot on the floor. Better shooters get a wider window, deep shots get a narrower one, and each legend has one signature ability that bends the rules. A defender close to you makes it smaller, so get free first. Make three in a row and you're **on fire**: the window grows and the ball burns.

## The legends

| Legend | # | Height | Signature ability |
|---|---|---|---|
| Steph Curry | 30 | 6'2" | **Logo Range**: deep threes keep a full-size green window and score +1 |
| Michael Jordan | 23 | 6'6" | **Air Time**: dunks from further out, longer hang time, +1 per dunk |
| Kobe Bryant | 24 | 6'6" | **Mamba Mentality**: green window doubles in the last 10 seconds |
| LeBron James | 23 | 6'9" | **Freight Train**: fast for his size, huge dunks |
| Shaquille O'Neal | 32 | 7'1" | **Glass Breaker**: dunks can shatter the backboard (but threes are hard) |
| Allen Iverson | 3 | 6'0" | **The Crossover**: fastest player, quickest first step |
| Kevin Durant | 35 | 6'11" | **Unblockable**: widest mid-range green window |
| Kyrie Irving | 11 | 6'2" | **Ankle Breaker**: quickest change of hands, and defenders who miss are off balance for longer |

Every legend has a detailed human body and face of their own, moved by motion capture. Jersey and shorts are simulated cloth that swings when the player runs, stops and jumps. On the legend screen, press `F` for a **face close-up**. [HOW-THE-PLAYERS-WORK.md](HOW-THE-PLAYERS-WORK.md) explains how it all works, with videos to learn more.

Names, ratings, heights and kits are in [`src/game/characters/roster.js`](src/game/characters/roster.js). Body and face shapes are in [`scripts/humans/legends.mjs`](scripts/humans/legends.mjs); the [guide next to it](scripts/humans/README.md) shows how to change a face. The bodies are built from the free [MakeHuman](https://static.makehumancommunity.org/) model (CC0, see the [credits](public/models/humans/CREDITS.md)).

> These are fan tributes for a personal, non-commercial project. Real names and likenesses belong to the players, so if you ever publish the game commercially, rename the roster first (one file). Team names and logos are deliberately not used: jerseys show city names.

## The venues

| Venue | What it is |
|---|---|
| Legends Arena | Official NBA-style arena: night game, thousands of moving fans, jumbotron, glossy hardwood |
| Sunset Beach | Sea-shore court with waves, palm trees and a golden sunset |
| Gully Court | Indian street court in a busy, colourful lane |
| Skyline Rooftop | Court on top of a skyscraper, city lights all around |
| Neighbourhood Park | Park court with chain nets and big trees on a sunny afternoon |
| Old School Gym | School gym with fans on wooden bleachers and championship banners |
| Neon Rain | Night street court; wet asphalt mirrors the neon signs |
| Alpine Court | Mountain court with snow banks, pine trees and falling snow |

Every venue uses the same regulation court and hoop positions, so the rules and records are the same everywhere. Venues load only when you pick them. Skies, lighting and many surfaces come from real HDR photos and PBR textures from [Poly Haven](https://polyhaven.com) (CC0, free to use); [`public/venues/CREDITS.md`](public/venues/CREDITS.md) lists them.

The fans in the arena and the gym are 3D people too. They clap for a basket, jump up for a dunk and groan when you lose the ball. The clock above the arena's hoops runs as well: it shows the shot clock, the seconds that are left or the points, depending on the game.

**Shortcut links** jump straight into a game, handy for testing or sharing: [`https://aman-pokhariya.github.io/courtside/?legend=jordan&venue=gully&autostart=shootaround`](https://aman-pokhariya.github.io/courtside/?legend=jordan&venue=gully&autostart=shootaround). They work at `http://localhost:5190/` too.

| Option | Values |
|---|---|
| `autostart` | `shootaround`, `blitz`, `three-point`, `around-world`, `horse`, `one-on-one` or `three-on-three` |
| `legend`, `rival` | `curry`, `jordan`, `kobe`, `lebron`, `shaq`, `iverson`, `durant` or `kyrie` (`rival`: who you play against) |
| `venue` | `arena`, `beach`, `gully`, `rooftop`, `park`, `gym`, `neon` or `snow` |
| `view` | Camera: `follow`, `eyes` (first person), `close`, `broadcast` or `sky` |
| `quality` | Graphics: `low`, `medium`, `high` or `ultra` |
| `difficulty` | Games against others: `easy`, `medium` or `hard` |
| `rules` | 3 on 3: `nba` or `street` |
| `length` | 3 on 3: `short` or `official` |
| `demo` | Games against others: the computer plays for you, and you watch (no value needed) |

## Game modes

Against the computer, on three difficulty levels:

| Mode | Rules |
|---|---|
| 🐴 H-O-R-S-E | Make any shot, and your opponent has to copy it. A missed copy costs a letter, and whoever spells HORSE first loses. No dunks, and the last ten shots can't be used again |
| ⚔️ 1 on 1 | Half court, first to 11. 1 point inside the arc, 2 outside. After a steal or a rebound, take the ball behind the arc first. No fouls |
| 🤝 3 on 3 | You and two computer teammates on half a court. You pick the rules in the menu |

**The rules of 3 on 3:**

| | NBA rules | Street rules |
|---|---|---|
| A basket counts | 2, or 3 from behind the arc. A free throw counts 1 | 1, or 2 from behind the arc |
| A game takes | Four quarters of 2 minutes (short: 1 minute) | Until 21 points or 10 minutes (short: 11 points or 5 minutes) |
| Time to shoot | 24 seconds, or 14 after a rebound in attack | 12 seconds |
| After a tie | Overtime | Whoever makes 2 more points first wins |
| Fouls | Hitting the arm instead of the ball, running into somebody who shoots, running over a defender who stands still | None |
| Free throws | 2 or 3 after a foul on a shot, 1 if it went in anyway. From the fifth team foul in a quarter on, 2 after every foul | None |
| You also lose the ball by | stepping over a line, or standing in the paint for 3 seconds | |
| Touching a shot on its way down | Goaltending: it counts | It just goes on |

With both, whoever wins the ball back takes it behind the arc first, because half a court stands for both ends. These parts of the NBA rules are left out: travelling and double dribble (they can't happen, the game dribbles for you), jump balls, timeouts and substitutes. The street rules come from official 3x3 basketball, without its fouls.

On your own:

| Mode | Rules | Record |
|---|---|---|
| 🏀 Shootaround | Free play on both hoops, no clock. Chase your own rebounds | Points |
| ⏱️ 60-Second Blitz | Ball comes back automatically. +1 for perfect releases, double points when on fire | Points |
| 🎯 Three-Point Contest | 5 racks × 5 balls in 60 s. 1 point per make, money ball = 2 | Points (max 30) |
| 🌍 Around the World | Make a shot from each of 7 spots. Fastest time wins | Time (lower is better) |

Your records and the games you won are saved in your browser (localStorage), so nothing is sent anywhere.

## How the code is organised

```
courtside/
├── public/models/        The skeleton and sneakers (player.glb), the walking and running animations, and humans/ (bodies and skins, recorded moves, the crowd)
├── public/venues/<id>/   Each venue's sky, surfaces and thumbnail (shared/ is used by several venues)
├── src/
│   ├── App.jsx           Shows one screen at a time: title → legend → venue → mode → game
│   └── game/
│       ├── GameStage.jsx     The 3D court with everything on it. It opens behind the mode menu
│       ├── play/             The game world without React: court, ball, players, moves, defence, mouse and keys, camera
│       ├── match/            One component per kind of game, the rules of H-O-R-S-E, 1 on 1 and 3 on 3 (street and NBA), and the computer players
│       ├── modes/            scoring.js and modes.js: points, shot zones and the solo modes as plain, tested functions
│       ├── state/            store.js (screens, settings, records), events.js (event bus), live.js (per-frame data)
│       ├── characters/       roster.js (the legends), their 3D bodies, clothes and celebrations, the turntable
│       ├── court/            The ball, and the rigs that move a body: dribbling, shooting, recorded moves, feet on the floor
│       ├── crowd/            The people in the stands
│       ├── venues/           registry.js (the 8 venues), VenueScene.jsx, one folder per venue, and shared/ (hoops, court lines, sun)
│       ├── loading/          Skies and pictures, and what to download while you're still in the menus
│       ├── graphics/         Quality presets, post-processing, soft shadows, shader warm-up
│       ├── effects/          3D particles (trails, fire, confetti, glass) and on-screen callouts
│       ├── audio/            Every sound and both music tracks, generated in code (no audio files)
│       ├── ui/               The menus, the display during a game, touch controls, pause, results, settings
│       └── publicUrl.js      The address of a file in public/ (use it for every model and picture)
├── .github/workflows/    deploy.yml: tests, builds and publishes the game after every push
├── scripts/              Tools: humans/ (bodies, faces, crowd), motion/ (recorded moves), pictures/ (venues), e2e/ (browser tests)
└── tests/                Unit tests (node --test)
```

The parts talk through **events** instead of importing each other: the game announces `shot:result`, `dunk`, `fire:start` and so on (see the catalogue at the top of [`src/game/state/events.js`](src/game/state/events.js)), and the sound, effects, crowd and lighting code each listen for what they care about.

## Tech

React 19, Vite 8, Tailwind CSS 4, three.js with React Three Fiber and drei, `@react-three/postprocessing`, and the Web Audio API.

## Publishing

**It happens by itself.** Every push to `main` starts [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): GitHub runs the unit tests, builds the game and puts it online at [aman-pokhariya.github.io/courtside](https://aman-pokhariya.github.io/courtside/). The [Actions page](https://github.com/aman-pokhariya/courtside/actions) shows how it went. If a test or the build fails, the version that is online stays as it was.

In your own copy of this repository, first set **Settings → Pages → Source** to **GitHub Actions**.

Any other static host works too (Vercel, Netlify, Cloudflare Pages): run `npm run build` and upload the `dist/` folder. It can sit at the root of a site or in a folder, and there are no environment variables or servers to set up.
