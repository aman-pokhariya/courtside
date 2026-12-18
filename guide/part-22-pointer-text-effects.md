# Part 22: Effects that follow your mouse, and living text

**At the end of this part** the site reacts to the mouse:

- a **custom cursor**: a dot, plus a ring that trails behind it, grows over links, and shows a word like "Open" or "Read" over cards
- **magnetic** buttons that lean toward the pointer
- cards that **tilt in 3D** with a moving glare, and a **spotlight** glow that follows the pointer along their border
- a burst of **sparks** wherever you click
- the sunset scene's layers lean with the mouse (**parallax**)

And the text comes alive. Section labels **decode** from random characters, titles slide up **word by word**, numbers **count up**, sections arrive in **eight different ways**, the logo **glitches** when you point at it, and your name in the hero has a slow **shimmer**.

The mouse effects only run in Crazy mode on a computer with a mouse or trackpad. The text effects run in Crazy mode everywhere.

---

## Things you do by hand

Nothing to set up. Move the mouse over the hero, the project cards and the navbar buttons, and click anywhere.

You can give any element these effects with an attribute, no JavaScript needed:

| Attribute | Effect |
|---|---|
| `data-cursor="Play"` | the cursor shows "Play" over it |
| `data-magnetic` (or `data-magnetic="0.25"` for a weaker pull) | it leans toward the pointer |
| `data-tilt` | it tilts in 3D, with a glare |
| `data-spotlight` | a glow follows the pointer along its border |

---

## The files in this part

| File | What it does |
|---|---|
| `client/src/features/fx/CustomCursor.jsx` | The dot and the trailing ring |
| `client/src/features/fx/PointerEffects.jsx` | Magnetic, tilt and spotlight, with one set of listeners for the whole page |
| `client/src/features/fx/ClickSparks.jsx` | The sparks, drawn on a `<canvas>` |
| `client/src/features/fx/TextFx.jsx` | `SplitWords`, `ScrambleText` and `CountUp` |
| `client/src/components/Reveal.jsx` | The eight ways a section can appear |
| `client/src/pages/public/components/SectionHeading.jsx` | Every heading: a decoding label and a sliding title |
| `client/src/pages/public/sections/Hero.jsx`, `client/src/features/hero/SunsetScene.jsx` | The mouse parallax |
| `client/src/components/Logo.jsx`, `client/src/pages/NotFound.jsx` | The glitch |
| `client/src/index.css` | The styles for all of it |

---

## How it works

### Who gets the mouse effects

`(pointer: fine)` is a media query that is true when the main pointer is precise: a mouse or a trackpad. Phones and tablets have a "coarse" pointer (a finger) and nothing to hover with, so the cursor, magnetic, tilt and sparks are skipped there.

### The custom cursor

The normal cursor is hidden with `cursor: none`, except in text boxes, where you need the text cursor. Two elements take its place:

- The **dot** follows the mouse exactly.
- The **ring** follows with a delay. Each frame it moves 18% of the remaining distance (the same lerp idea as smooth scrolling). The loop stops once the ring catches up, so a still mouse costs nothing.

`mix-blend-mode: difference` makes them invert whatever is underneath, so they show on dark and light parts of the page. Over a link or button the ring grows. Over something with `data-cursor`, it becomes a solid sunset-coloured disc with the word inside. Only `transform` changes every frame, which the graphics card can do without redrawing the page.

### One listener for every pointer effect

Instead of one listener per card, `PointerEffects.jsx` listens to `pointermove` once, on the window. Each move only remembers where the pointer is. The real work happens at most once per frame, in `requestAnimationFrame`:

1. Find the nearest `[data-magnetic]`, `[data-tilt]` and `[data-spotlight]` around the pointer with `closest()`.
2. **Measure** all of them first (`getBoundingClientRect`).
3. Then **write** the results as CSS variables.

Measuring after writing would force the browser to lay out the page again (Part 23 explains this "layout thrashing").

- **Magnetic:** move the element by a fraction of the pointer's distance from its centre: `translate(dx * 0.35, dy * 0.35)`. A CSS transition smooths it.
- **Tilt:** `px` and `py` are the pointer's position inside the card, from 0 to 1. Then `--rx = (0.5 - py) × 8deg` and `--ry = (px - 0.5) × 10deg`, and CSS does the rest:

```css
html[data-motion="crazy"] [data-tilt] {
  transform: perspective(1000px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg));
}
```

  The glare is a white radial gradient in `::after`, centred on the pointer (`--gx`, `--gy`).
- **Spotlight:** a 240px glow centred on the pointer (`--sx`, `--sy`), shown only in a 1px ring. A CSS **mask** cuts the middle out, leaving just the border.

### Click sparks

A `<canvas>` covers the whole screen with `pointer-events: none`, so clicks pass through it. On each click, 10 sparks are spread around a circle. Every frame, each spark flies out (fast at first, then slowing), shrinks and fades. After 0.45 seconds they're gone, and the drawing loop stops until the next click.

### Living text

- **`SplitWords`**: each word sits in its own box with `overflow: hidden`. The word starts pushed down below its box (`translateY(110%)`) and slides up when the heading appears, each word 70 ms after the one before.
- **`ScrambleText`**: for 0.9 seconds the label shows random characters. At progress `p`, the first `p × length` letters are already the real ones, so it "locks in" from left to right.
- **`CountUp`**: counts from 0 with "ease-out expo", `1 - 2^(-10p)`: fast at first, then gently landing on the number.

Screen readers would read every random frame, so each effect has a hidden copy of the real text (`sr-only`), and the animated copy is `aria-hidden`.

These effects change their text 60 times a second. Doing that with React state would re-render the component 60 times a second for nothing. So React renders the real text once (the page always has its true size), and the animation changes that same text node directly through `nodeValue`.

### Eight ways to appear

`<Reveal variant="...">` adds a class like `reveal-zoom`. Each class sets a different hidden starting point, and `.is-visible` removes it with a transition. An `IntersectionObserver` adds `is-visible` once, the first time the element scrolls into view.

A lesson from testing: one observer call can bring **several entries** for the same element. After opening a link like `/#journey`, the page jumps there instantly, so the call brings "hidden" (measured before the jump) and then "visible". The first version read only the first entry, `([entry]) => ...`, and whole sections stayed invisible. Now every observer checks all the entries (or the newest one):

```js
new IntersectionObserver((entries) => {
  if (entries.some((entry) => entry.isIntersecting)) setVisible(true);
});
```

| Variant | Starts as |
|---|---|
| `up` | 24px lower |
| `fade` | invisible |
| `blur` | blurred |
| `zoom` | slightly smaller |
| `left`, `right` | off to one side |
| `flip` | tipped back, like a page |
| `wipe` | cut away by `clip-path`, then uncovered top to bottom |

### Glitch, shimmer and parallax

- **Glitch:** the text is copied into `::before` and `::after` (from `data-text`), coloured coral and sea, cut into strips with `clip-path`, and jerked sideways in steps.
- **Shimmer:** your name's gradient is 220% wide, and its `background-position` slides slowly back and forth.
- **Parallax:** the pointer's position across the screen, from -1 to 1, goes into `--mx` and `--my`. Each layer of the sunset moves by `calc(var(--mx) * amount * 0.25px)`. Far layers have a small amount and near ones a big one, which looks like depth.

---

## Check that it works

- [ ] The cursor ring grows over buttons, shows OPEN over project cards and READ over blog posts, and disappears in text boxes.
- [ ] Navbar icons and the hero buttons lean toward the mouse.
- [ ] Project cards tilt toward the pointer, with a glare and a glowing border.
- [ ] Clicking anywhere shows a little burst of sparks.
- [ ] Section labels decode, titles slide up word by word, and the numbers in About count up.
- [ ] On a phone, the normal touch behaviour stays: no custom cursor, no tilt.

## If something goes wrong

| Problem | Fix |
|---|---|
| No custom cursor | It needs Crazy mode, the **Custom cursor** switch on, and a mouse or trackpad. |
| The cursor shows a word everywhere | `data-cursor` is set on a large parent. Put it on the card itself. |
| A new card doesn't tilt | It needs `data-tilt`, and the site must be in Crazy mode. |

## Questions you might be asked

**How does the cursor ring trail behind the mouse?** On every frame it moves a fixed fraction of the remaining distance to the mouse (linear interpolation), so it moves fast when far away and slows down as it gets close.

**Why one `pointermove` listener instead of one per card?** It's less work for the browser, and it lets the code measure every element first and write afterwards, once per frame.

**How does the 3D tilt work?** The pointer's position inside the card becomes two angles in CSS variables, and CSS applies `perspective()` with `rotateX` and `rotateY`.

**What is an IntersectionObserver, and what's the catch?** A browser API that tells you when an element enters or leaves the screen, without checking on every scroll. The catch: one call can bring several entries, so read all of them, or the newest, never just the first.

**How do you keep animated text accessible?** Screen readers get a hidden copy of the real text, and the animated version is marked `aria-hidden` so it isn't read out.

**Why change the text node directly instead of using `setState`?** A re-render 60 times a second would be wasted work. React still renders the real text, so the page keeps its true size, and the animation only changes the visible characters.
