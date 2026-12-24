# Courtside Legends

### ▶ [Play it in your browser](https://aman-pokhariya.github.io/courtside/)

**A 3D basketball game that runs in your browser.** Pick an all-time great and a venue (an NBA arena, a beach at sunset, an Indian gully court and seven more). Play **1 on 1**, **3 on 3** or **H-O-R-S-E** against the computer, or chase records on your own. Hit the green on the shot meter, fake, step back, lay it in five different ways, dunk and drain logo threes.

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

| Key | Action |
|---|---|
| `W` `A` `S` `D` / arrows | Move (relative to the camera) |
| `Shift` | Sprint |
| `CapsLock` | Walk / run toggle |
| `Space` (hold, then let go) | Shoot: release while the needle is in the **green** window. The bright centre is a **perfect** release (always a swish) |
| `Space` while running at the rim | Layup. The way you come decides which one: finger roll, floater, euro step, reverse or power layup |
| `Shift` + `Space` near the rim | Dunk (legends with a dunk rating of 55 or more) |
| `F` | Fake a shot. Keep `Space` down to shoot right after it |
| `C` | Step back. Steer to a side for a side step |
| `V` | Switch camera: follow, broadcast, close, sky |
| Drag the mouse, wheel | Turn the camera, zoom |
| `Esc` / `P` | Pause menu (settings, restart, change legend, venue or mode) |

What some keys do depends on the game:

| Key | On your own | Against others, with the ball | Against others, in defence |
|---|---|---|---|
| `Space` | Shoot | Shoot | Jump: block a shot or grab a rebound |
| `F` | Fake | Fake | Grab at the ball (a miss leaves you off balance) |
| `E` | Turn the camera | 3 on 3: pass to the teammate with the thin ring | |
| `Q` | Turn the camera | | 3 on 3: play the teammate closest to the ball |
| `R` | Get a loose ball back | | |

Phones and tablets get a joystick and buttons for all of this.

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
| Larry Bird | 33 | 6'9" | **Called Shot**: money balls are worth 3 in the Three-Point Contest |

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
| Under the Bridge | Urban cage court under a highway overpass |
| Neon Rain | Night street court; wet asphalt mirrors the neon signs |
| Red Rock Canyon | Court on a desert mesa between red cliffs |
| Alpine Court | Mountain court with snow banks, pine trees and falling snow |

Every venue uses the same regulation court and hoop positions, so the rules and records are the same everywhere. Venues load only when you pick them. Skies, lighting and many surfaces come from real HDR photos and PBR textures from [Poly Haven](https://polyhaven.com) (CC0, free to use); [`public/venues/CREDITS.md`](public/venues/CREDITS.md) lists them.

The fans in the arena and the gym are 3D people too. They clap for a basket, jump up for a dunk and groan when you lose the ball.

**Shortcut links** jump straight into a game, handy for testing or sharing: [`https://aman-pokhariya.github.io/courtside/?legend=jordan&venue=gully&autostart=shootaround`](https://aman-pokhariya.github.io/courtside/?legend=jordan&venue=gully&autostart=shootaround). They work at `http://localhost:5190/` too.

| Option | Values |
|---|---|
| `autostart` | `shootaround`, `blitz`, `three-point`, `around-world`, `horse`, `one-on-one` or `three-on-three` |
| `legend`, `rival` | `curry`, `jordan`, `kobe`, `lebron`, `shaq`, `iverson`, `durant` or `bird` (`rival`: who you play against) |
| `venue` | `arena`, `beach`, `gully`, `rooftop`, `park`, `gym`, `bridge`, `neon`, `canyon` or `snow` |
| `quality` | Graphics: `low`, `medium`, `high` or `ultra` |
| `difficulty` | Games against others: `easy`, `medium` or `hard` |
| `length` | 3 on 3: `short` or `official` |
| `demo` | Games against others: the computer plays for you, and you watch (no value needed) |

## Game modes

Against the computer, on three difficulty levels:

| Mode | Rules |
|---|---|
| 🐴 H-O-R-S-E | Make any shot, and your opponent has to copy it. A missed copy costs a letter, and whoever spells HORSE first loses. No dunks, and the last ten shots can't be used again |
| ⚔️ 1 on 1 | Half court, first to 11. 1 point inside the arc, 2 outside. After a steal or a rebound, take the ball behind the arc first |
| 🤝 3 on 3 | You and two computer teammates. Like official 3x3: first to 21 or 10 minutes, and 12 seconds to shoot. A short game goes to 11 or 5 minutes |

There are no fouls or free throws yet.

On your own:

| Mode | Rules | Record |
|---|---|---|
| 🏀 Shootaround | Free play on both hoops, no clock. Chase your own rebounds | Points |
| ⏱️ 60-Second Blitz | Ball comes back automatically. +1 for perfect releases, double points when on fire | Points |
| 🎯 Three-Point Contest | 5 racks × 5 balls in 60 s. 1 point per make, money ball = 2 | Points (max 30, or 35 with Larry Bird) |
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
│       ├── play/             The game world without React: court, ball, players, moves, defence, keys, camera
│       ├── match/            One component per kind of game, the rules of H-O-R-S-E, 1 on 1 and 3 on 3, and the computer players
│       ├── modes/            scoring.js and modes.js: points, shot zones and the solo modes as plain, tested functions
│       ├── state/            store.js (screens, settings, records), events.js (event bus), live.js (per-frame data)
│       ├── characters/       roster.js (the legends), their 3D bodies, clothes and celebrations, the turntable
│       ├── court/            The ball, and the rigs that move a body: dribbling, shooting, recorded moves, feet on the floor
│       ├── crowd/            The people in the stands
│       ├── venues/           registry.js (the 10 venues), VenueScene.jsx, one folder per venue, and shared/ (hoops, court lines, sun)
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
