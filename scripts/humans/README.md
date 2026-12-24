# How the players and the crowd are made

The game never runs these scripts. They made the files in `public/models/humans/`, and you only need them if you want to change a body or a face.

## Change a face in four steps

You need Node 22 or newer, and Python 3 with Pillow and numpy (`pip install pillow numpy`).

1. **Get the source files** (about 65 MB, once). Put them outside the project:

   ```
   node scripts/humans/fetch-sources.mjs C:/humans-source
   ```

2. **Edit the recipe** in `legends.mjs`. `LEGENDS` is the shape and `LOOKS` is the paint. For example, `'chin/chin-width-incr': 0.4` means 40% of the "wider chin" shape. Every shape has a partner that does the opposite (`-incr` / `-decr`).

3. **Build the shapes** (about 10 s). This step rebuilds all eight legends:

   ```
   node scripts/humans/build-geometry.mjs C:/humans-source/data
   ```

4. **Paint the skin** (about 6 s for one legend). Add `--preview` for a quick half-size try, and leave out the name to paint everybody:

   ```
   node scripts/humans/bake-skin.mjs C:/humans-source curry
   ```

To see the result, run `npm run dev`, choose the legend and press `F` for the face close-up. For several faces side by side, open
`http://localhost:5190/src/game/characters/dev/stage.html?cells=curry:face:0.3,kobe:face:0.3&cols=2`.

## Change the crowd

The stands are filled with sixteen different people: a student, a grandma, a boss, a dancer and so on. They are described in `crowd/kinds.mjs` (age, height, weight, hair, beard), and what they do is in `crowd/moves.mjs`. After a change:

```
node scripts/humans/crowd/build.mjs C:/humans-source
```

It takes about a minute and writes `crowd.bin` (all bodies and moves) and two pictures: `crowd-faces.webp` and `crowd-clothes.webp`. To look at the people, run `npm run dev` and open
`http://localhost:5190/src/game/crowd/dev/crowd.html?view=kinds&move=cheer`.

How 3,000 people fit into a game that also has to run on a laptop:

1. Everybody shares one simple body with 600 points. A player has about 20,000.
2. While the court loads, `src/game/crowd/bake.js` works out where all 600 points are in each of 106 poses, for all sixteen people. It writes the places into a "picture" in the memory of the graphics card.
3. After that, the graphics card only looks up places in that picture. The program just says "person 812 starts to clap now".
4. People further away get bodies with fewer triangles: 1,145, then 447, then 157.
5. Shirts, trousers, hair and skin get their colours while they are drawn, so no two people next to each other look the same.

## What each file does

| File | Job |
|---|---|
| `legends.mjs` | The recipes: body shape, face shape, skin tone, hair, beard and brows of every legend |
| `fetch-sources.mjs` | Downloads the free MakeHuman files |
| `makehuman.mjs` | Reads those files and mixes the shapes |
| `refine.mjs` | Adds points where the mesh is too coarse, and cuts it along a line (used for the jersey) |
| `build-geometry.mjs` | Puts everything together and writes `base.bin` (shared) and `<legend>.bin` |
| `jersey.mjs` | Tailors the jersey: cuts it, flattens it for printing, drapes it over each body, adds the ribbed edges |
| `headwear.mjs` | Headbands, braids and long hair, measured on each skull |
| `faceZones.mjs` | Where hairlines, beards and brows sit |
| `headMap.mjs` | Which spot of the head every pixel of the face picture belongs to |
| `occlusion.mjs` | How much open air every point sees (nostrils and ears stay dark) |
| `bake-skin.mjs` | Paints the skin, hair by hair |
| `bake-shared.mjs` | Pictures all legends share: pores, hair tiles, eyes |
| `images.mjs`, `encode.py`, `pack.mjs` | Write the picture and `.bin` files |
| `slim-avatar.mjs` | Makes `player.glb` (the skeleton and the shoes) from the original avatar file |
| `crowd/kinds.mjs` | Who sits in the stands |
| `crowd/body.mjs`, `crowd/people.mjs` | The bodies, and the clothes that hang on them |
| `crowd/hair.mjs`, `crowd/pictures.mjs` | Hair and hats; faces and clothes |
| `crowd/puppet.mjs`, `crowd/moves.mjs` | Moves arms and legs like a puppet: sit, talk, clap, jump up, wave |
| `crowd/reduce.mjs`, `crowd/draw.mjs` | Fewer triangles without losing the shape; draws a body into a picture |
| `crowd/build.mjs` | Puts everything together and writes the three crowd files |

## Where the source files come from

- **MakeHuman base mesh, shape targets and skin photos:** [MakeHuman Community](https://static.makehumancommunity.org/) (Data Collection AB, Joel Palmius, Jonas Hauquier), released under [CC0](https://static.makehumancommunity.org/about/license.html).
- **Bone weights for the Mixamo skeleton:** the MPFB2 project of the same community, also CC0.

CC0 means free to use for anything, with no credit required. No MakeHuman program code is used here.

The faces are hand-tuned tributes. No photos or scans of the real players were used.
