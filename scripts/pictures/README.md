# How the pictures of the courts are made

The game never runs these scripts. They made the small files in `public/venues/` from big originals, and you only need them if you want to change a floor, a wall or a sky.

| File | Job |
|---|---|
| `shrink.py` | Makes a small `.webp` or `.avif` from every original |
| `read-hdr.mjs` | Splits a sky photo into colours and glow (used by `shrink.py`) |
| `paint-ball.mjs` | Paints the leather of the basketball |

## Change a picture

You need Python 3 with Pillow 11.3 or newer and numpy (`pip install pillow numpy`), and Node 22 or newer.

1. Make a folder outside the project for the originals, with one folder per venue inside, for example `C:/pictures/gym/`.
2. Download the picture from [Poly Haven](https://polyhaven.com) (1k size, or 2k for a sky) and give it the name from the table below: `_diff` for the colours, `_nor` for the bumps ("nor gl"), `_rough` for the shine.
3. Run

   ```
   python scripts/pictures/shrink.py C:/pictures public/venues
   ```

4. If a file is new, add its name to `src/game/venues/pictures.js`. A test compares that list with the folder.

For the ball, run `node scripts/pictures/paint-ball.mjs C:/pictures/shared` before step 3. It opens the browser of the tests (see `TESTING.md`).

## Why the files are so small

- Bumps are saved as `.avif`. It keeps about three times more detail than `.webp` at the same size, because it doesn't blur the colours. (In a bump picture, the colours are directions.)
- A sky photo knows how bright the sun really is. Instead of one big `.hdr` file, the game loads two ordinary pictures: the photo, and how many times brighter than white every spot is. `src/game/loading/Sky.jsx` puts them together again.
- Floors and barks that several courts use are stored once, in `shared/`.

## Where each picture comes from

All of them are from Poly Haven and free to use (CC0). The names are the ones on their website.

| Files | Original |
|---|---|
| `shared/asphalt_*` | Asphalt 02 |
| `shared/bark_diff` | a tree bark |
| `shared/court_*` | a worn concrete floor |
| `shared/ball_*` | painted by `paint-ball.mjs` |
| `arena/wood_*` | a light wooden floor |
| `beach/sand_*`, `beach/planks_*`, `beach/sky` | sand, old planks, a sunset |
| `bridge/concrete_*`, `bridge/sky` | Concrete Wall 008, Urban Courtyard 02 |
| `canyon/ground_*`, `canyon/rock_*`, `canyon/sky` | desert ground, red rock, an afternoon sky |
| `gully/concrete_*`, `plaster_*`, `shutter_*`, `gully/sky` | Cracked Concrete, Painted Plaster Wall, Rusted Shutter, Sunset Jhbcentral |
| `gym/block_*`, `gym/wood_*`, `gym/sky` | Concrete Block Wall, Old Wooden Floor 01, School Hall |
| `neon/brick_*`, `neon/shutter_*`, `neon/sky` | Brick 4, Painted Metal Shutter, Kloppenheim 07 Pure Sky |
| `park/grass_diff`, `park/leaves_*`, `park/sky` | grass, leaves, Meadow 2 |
| `rooftop/concrete_*`, `tiles_*`, `skyline`, `rooftop/sky` | Concrete Floor 02, Rubber Tiles, Shanghai Bund |
| `snow/snow_*`, `planks_*`, `twigs_*`, `snow/sky` | snow, old planks, fir twigs, Passendorf Snow |
