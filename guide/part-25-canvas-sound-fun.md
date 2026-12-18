# Part 25: Canvas and sound fun

**At the end of this part** the site has atmosphere, and a few surprises:

- a soft **aurora** of slowly drifting colours behind the sections, and a fine **film grain** over everything
- **sound design**, made entirely in code: clicks, chimes, whooshes, typewriter keys in the terminal, a rising tone at sunrise and a falling one at sunset. It's **off** until the visitor turns it on.
- **sunset ambience**: soft waves and wind chimes, also off until switched on
- **confetti** when someone sends you a message, or types `party` in the terminal
- **Matrix rain** in sunset colours (`matrix` in the terminal, or "Enter the Matrix" in Ctrl+K)
- a **constellation** behind Contact: drifting stars that link up with each other and with your mouse
- when the visitor switches to another tab, the tab's title says **"🌅 Come back, the sun is still setting…"**

---

## Things you do by hand

Nothing to set up. Click ⚡ and turn on **Sound effects**, then **Sunset ambience**. In the terminal (`), try `party`, `matrix`, `sound on` and `sound off`. Ctrl+K has an **Effects** group with the same actions.

---

## The files in this part

| File | What it does |
|---|---|
| `client/src/layouts/PublicLayout.jsx` | The aurora and the grain |
| `client/src/features/fx/sound.js` | Every sound, made with the Web Audio API |
| `client/src/features/fx/AmbientSound.jsx` | Starts and stops the waves and chimes |
| `client/src/features/fx/confetti.js` | The confetti physics |
| `client/src/features/fx/MatrixRain.jsx` | The digital rain |
| `client/src/features/fx/Constellation.jsx` | The stars behind Contact |
| `client/src/hooks/useTabTitle.js` | The "come back" title |
| `client/src/features/terminal/commands.js`, `client/src/features/palette/CommandPalette.jsx` | The `party`, `matrix`, `fx` and `sound` commands |

---

## How it works

### Aurora and grain

The aurora is three huge circles, each filled with a radial gradient that fades to transparent, and blurred. In Crazy mode, each one slowly moves and grows with a 26 to 38 second animation. Only `transform` is animated, which the graphics card handles without redrawing the page.

The grain is a tiny noise picture made by an SVG filter (`feTurbulence`), written straight into the CSS as a data URL, so nothing downloads. It's tiled over the whole screen at 4.5% opacity and nudged to a new spot five times a second, which looks like film.

### Sound without a single audio file

The **Web Audio API** builds sound from parts connected like a chain of guitar pedals:

```
oscillator (makes a wave) → gain (volume) → master volume → speakers
```

A short note, `tone()`, is an oscillator plus a volume that rises in 12 ms and then fades away exponentially, which sounds like a soft pluck. Sliding the pitch while it plays gives the sunrise (up) and sunset (down) sounds. A **whoosh** is a burst of random noise through a filter whose pitch sweeps upward. The chimes use notes from the **pentatonic scale**, five notes that always sound pleasant together, whatever order they come in.

Browsers refuse to play sound until the visitor has clicked or pressed a key on the page (the **autoplay policy**). That suits this site: sound is off by default, and turning it on is a click.

### The sunset ambience

- **Waves:** brown noise. Each sample is the previous one plus a tiny random step, so the signal wanders slowly, which sounds like a deep, soft rumble. A low-pass filter at 520 Hz takes away the hiss.
- **Swells:** a very slow oscillator, once every 12 seconds, moves the volume up and down. An oscillator used to control something else is called an **LFO** (low-frequency oscillator). Each swell sounds like a wave rolling in.
- **Chimes:** every 6.5 seconds, a random pentatonic note, very quietly.

It fades in over 3 seconds and fades out over 1. It also stops when the tab is hidden, so it never plays in the background.

### Confetti physics

Each piece of confetti has a position, a velocity, a spin and a colour. On every frame:

```js
piece.vy += GRAVITY;   // gravity pulls it down a little more
piece.vx *= DRAG;      // air slows it a little
piece.vy *= DRAG;
piece.x += piece.vx;   // then it moves by its velocity
piece.y += piece.vy;
```

That's the core of every particle system. Pieces that fall off the screen are removed, and when none are left the canvas removes itself, so nothing keeps running.

### Matrix rain

The screen is split into columns 18 pixels wide. Each column has a "head" that drops one character about 22 times a second. Instead of clearing the canvas, each step paints a nearly transparent dark layer over it, so older characters fade into trails. It stops by itself after 8 seconds, or when you press a key or click.

The press of Enter that starts the rain is still travelling up through the page when the rain begins listening for "any key", and the first version stopped itself straight away. Now it starts listening 300 ms later.

### The constellation

Up to 110 stars drift slowly on a canvas behind the Contact section. On every frame, every pair of stars closer than 110 pixels is joined by a line, brighter the closer they are, and stars near the mouse link to it too. That's about 6,000 distance checks per frame, easy for any computer. The loop only runs while the section is on screen. The colours follow the theme: warm amber by day, pale gold by night.

### The come-back title

The `visibilitychange` event fires when the visitor switches tabs. `document.hidden` says which way: when it's hidden, the title changes to the message, and when the visitor comes back it changes back.

---

## Check that it works

- [ ] With sound on, buttons click softly, the terminal ticks as you type, and switching the theme plays a rising or falling tone.
- [ ] With sunset ambience on, you hear soft waves and an occasional chime. Switch tabs: it stops.
- [ ] `party` throws confetti, `matrix` starts the rain, and any key stops it.
- [ ] The stars behind Contact link up around your mouse.
- [ ] Switch to another tab: the title asks you to come back.

## If something goes wrong

| Problem | Fix |
|---|---|
| No sound at all | Turn on **Sound effects** in ⚡, and check the tab isn't muted. After a reload, click the page once: browsers block sound until you do. |
| `party` or `matrix` says the animations are calm | Switch to Crazy with ⚡ or `fx crazy`. If your system's reduce-motion setting is on, they stay off on purpose. |
| The constellation is missing | It only draws in Crazy mode and while the Contact section is on screen. |

## Questions you might be asked

**How do you make sounds without audio files?** With the Web Audio API: oscillators make tones, random numbers make noise, filters shape them and gain nodes control the volume over time.

**Why is sound off by default?** Unexpected sound is annoying, especially in a quiet room, and browsers block it before the visitor interacts anyway. The visitor turns it on when they want it.

**What is an LFO?** A low-frequency oscillator: a very slow wave that controls another setting, here the volume of the waves, instead of being heard itself.

**How does the confetti move?** Every frame, gravity is added to each piece's downward speed, drag slows it a little, and the piece moves by its speed. That's a basic particle simulation.

**Why use `<canvas>` for these effects instead of HTML elements?** Hundreds of moving pieces would mean hundreds of elements for the browser to lay out and draw. A canvas is one element that the code draws on directly, which is much faster for particles.
