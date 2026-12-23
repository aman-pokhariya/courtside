# How the players work

This page explains how the players in Courtside Legends are made: the bodies, faces, hair and moving clothes. You don't need to know 3D programming to read it.

## The short version

| Part | Trick | Where in the code |
|---|---|---|
| Body and face shape | One free human model, bent into eight people with "shape recipes" | [`scripts/humans/legends.mjs`](scripts/humans/legends.mjs) |
| Movement | A skeleton inside the body, moved by motion capture | [`human/humanBody.js`](src/game/characters/human/humanBody.js) |
| Skin | Detail from free skin photos, repainted for each legend, lit like real skin | [`scripts/humans/bake-skin.mjs`](scripts/humans/bake-skin.mjs), [`human/skinMaterial.js`](src/game/characters/human/skinMaterial.js) |
| Hair and beards | Many thin see-through layers stacked on top of each other | [`human/hair.js`](src/game/characters/human/hair.js) |
| Eyes | Real eyeballs with a clear front, blinking lids and lashes | [`human/eyes.js`](src/game/characters/human/eyes.js) |
| Clothes | A physics simulation that runs 3 to 4 times in every frame | [`clothSim.js`](src/game/characters/clothSim.js) |

## 1. The body: one model, eight people

> **Picture this:** a mixing desk with hundreds of sliders, one for chin width, one for nose length and so on. A legend is a note of where every slider stands.

A 3D model is a net of points joined by small triangles. The bodies start from **MakeHuman**, a free human model with 19,158 points.

MakeHuman comes with hundreds of **shape targets**. Each one is a list that says "to make the chin wider, move these points this far". A legend is a recipe of 25 to 31 of them:

```js
'chin/chin-width-incr': 0.4,   // 40% of the "wider chin" shape
```

I tuned the numbers by looking at the result, changing the recipe and looking again. This is also how character creators in games work.

**Skeleton.** The body works like a puppet: the sticks move, and the cloth follows. Inside the body are bones. Every skin point knows which bones it follows and how much: a point at the elbow follows the upper arm and the forearm about half each. When the animation turns a bone, the skin follows. The skeleton is the same as before, so running, dribbling, shooting and dunking all still work.

## 2. The skin

> **Try this:** hold a torch behind your fingers. They glow red, because light goes *into* skin. A plastic doll doesn't do that, and that is why simple 3D faces look like plastic.

**Painting.** Free skin photos bring real pores, creases and lips. A script removes their colour, keeps the detail and adds the legend's own skin tone. Real faces aren't one flat colour, so nose and cheeks get warmer, eye sockets darker and the area around the mouth greyer. Eyebrows, stubble and hairlines are drawn hair by hair.

**Light.** Light goes a few millimetres into real skin, bounces around and comes out again, mostly red. That's why shadows on a face have soft, slightly red edges. The technical name is **subsurface scattering**. The full calculation is too slow for a game, so the material uses a cheap version: light is allowed to reach a little around the corner, red further than green and blue.

This runs in a **shader**, a tiny program that the graphics card runs for every pixel. The skin shader also adds two kinds of shine (dull skin and a thin film of oil) and keeps nostrils, ears and the line between the lips dark.

## 3. Hair and eyes

> **Picture this:** print the same small dots on many sheets of clear plastic and stack the sheets with tiny gaps. From the side, the dots look like standing hairs.

**Hair.** Drawing 100,000 single hairs would be too slow. Instead, the scalp is drawn many times, each copy a little further out, and every copy shows only small dots. This is called **shell texturing**, and games use it for fur and grass too. Iverson's braids and Bird's longer hair are modelled shapes with a hair texture.

**Eyes.** Each eye is a ball with a clear bulge in front, and the iris lies a little deeper, so it shifts when you look from the side. Lids shade the eye, players blink at random moments, and the eyes make tiny movements, because perfectly still eyes look dead.

## 4. The clothes

> **Picture this:** a net of beads tied together with string, sewn to a belt. When the belt moves, the beads follow a little late, swing past and settle.

The fabric in the game is exactly such a net. In every frame, the code does this for every point:

1. **Keep moving.** The point continues at the speed it had (momentum). This is why the shorts swing on when a player stops.
2. **Fall.** Gravity pulls it down at 9.81 m/s², and the air slows it.
3. **Don't stretch.** If a thread between two points got too long, both ends are pulled back together. Threads may get shorter, because fabric folds.
4. **Don't go through things.** Points inside a leg, an arm or the body are pushed out again. Every point also knows which side of the leg it belongs on. Without that, the calf would run straight through the back of the shorts whenever a knee folds.
5. **Stay on.** The waistband and the shoulders are sewn to the body. The rest may drift only a few centimetres from where the animation puts it, so the shorts never fly away.

The heart of it is only a few lines (simplified):

```js
const speed = point - previous;             // how far it moved last time
previous = point;
point = point + speed * 0.99 + gravity * time * time;
```

There is no "speed" stored anywhere: the last two positions say it all. This is called **Verlet integration**, and fixing the positions afterwards is called **Position Based Dynamics**. Many game engines move cloth this way.

Two details make it stable. The steps are small (3 to 4 per frame), and the result is limited, so one slow frame can't make the shorts explode. All of it costs about 3 milliseconds per frame on this PC.

**Where the picture stops being true:** real cloth has far more threads. Our net has about 3,500 points and 16,000 strings for shorts and jersey together. So you get large folds and swinging, but no tiny wrinkles.

**The jersey pattern.** A number printed straight onto a curved chest would stretch. So the front and back of the jersey are first flattened, like a sewing pattern, then printed and draped over the body.

## 5. Try it yourself

Start the game with `npm run dev`, then:

- **See what the physics does:** open `http://localhost:5190/?legend=jordan&venue=gym&autostart=shootaround`, run around, then add `&nocloth=1` to the address and compare.
- **Play on the moon:** in [`clothSim.js`](src/game/characters/clothSim.js), change `gravity: -9.81` to `-1.6`. The clothes float. (Change it back afterwards.)
- **Change a face:** follow the four steps in [`scripts/humans/README.md`](scripts/humans/README.md).

## 6. Tools used

- **three.js** draws the 3D scene in the browser, **React Three Fiber** lets React control it, and **GLSL** is the language of the shaders.
- **MakeHuman** (free, CC0) for body shapes and skin photos, and **Mixamo's** skeleton layout for the bones.
- **Node.js** scripts build the bodies once, ahead of time. **Python** with Pillow only saves the pictures.
- **Playwright** opens the game in a real browser, plays it and takes screenshots. That's how the faces and clothes were checked.

## 7. Videos and reading

Start at the top. The links were checked on 23 December 2026.

| Video | Channel and length | What it covers |
|---|---|---|
| [JavaScript Tutorial with Three.js: 5 Projects for Beginners](https://www.youtube.com/watch?v=tPkJLnDqAKk) | freeCodeCamp, 85 min | Basic JavaScript and three.js. From 10:50: how pictures make a flat surface look bumpy or shiny, as on our skin and fabric |
| [MakeHuman 1.1: A Completely Free 3D Character Creator](https://www.youtube.com/watch?v=jJbkqc0isEQ) | Gamefromscratch, 12 min | The program our bodies come from |
| [Coding Challenge #20: 3D Cloth](https://www.youtube.com/watch?v=jrk_lOg_pVA) | The Coding Train, 31 min | Builds a cloth step by step: Verlet physics (1:10), gravity (6:17), threads (8:41), the whole cloth (13:26) |
| [The secret of cloth simulation](https://www.youtube.com/watch?v=z5oWopN39OU) | Ten Minute Physics, 6 min | The method behind our clothes, in JavaScript, by one of its inventors. [Demo and code](https://matthias-research.github.io/pages/tenMinutePhysics/index.html) (number 14) |
| [How Do Games Render Fur?](https://www.youtube.com/watch?v=9dr-tRQzij4) | Acerola, 29 min | Shell texturing, the layer trick used for hair and beards |
| [OpenGL Skeletal Animation Tutorial #1](https://www.youtube.com/watch?v=f3Cr8Yx3GGA) | ThinMatrix, 14 min | An overview of how bones animate a model |
| [Simple Character Controller](https://www.youtube.com/watch?v=EkPfhzIbp2g) | SimonDev, 10 min | A walking and running character in three.js, with smooth changes between the movements |
| [Shaders for Game Devs, Part 1](https://www.youtube.com/watch?v=kfM-yu0iQBk) | Freya Holmér, almost 4 hours | A full lecture. Good first stops: what shaders are (0:00) and first shader code (51:29) |

| Reading | Level |
|---|---|
| [Intro to Skeletons, Skinning, and Weights](https://gamedev101.gitbook.io/mod101/beginner-content/intro-to-skeletons-skinning-and-weights) | Easy |
| [three.js manual: Fundamentals](https://threejs.org/manual/#en/fundamentals) | Easy, the official guide |
| [Subsurface scattering explained](https://www.chaos.com/blog/subsurface-scattering-explained) | Medium, written for 3D artists |
| [Advanced Techniques for Realistic Real-Time Skin Rendering](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-14-advanced-techniques-realistic-real-time-skin) | Hard, a lot of maths |
