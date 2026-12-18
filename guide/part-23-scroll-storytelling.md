# Part 23: Scroll storytelling

**At the end of this part** scrolling tells a story:

- a thin **progress bar** at the top fills with sunset colours as you read
- **dots** on the right edge show which section you're in, and take you to any section
- after About, a giant **statement** about you lights up word by word as you scroll
- a **marquee** of your roles and skills drifts across the page, races when you scroll fast and turns around when you scroll back up
- the Projects section gets a **Gallery** view: the section stays pinned while your projects slide **sideways** past you
- changing the project filter makes the cards **glide** to their new places
- the Journey timeline's line **draws itself**

You'll also learn why scroll effects can make a page stutter, and the two fixes that keep this one smooth.

---

## Things you do by hand

Nothing to set up. Scroll the home page slowly from top to bottom. In Projects, click **Gallery** and keep scrolling. Back in **Grid**, click a few technology filters.

---

## The files in this part

| File | What it does |
|---|---|
| `client/src/features/fx/ScrollProgress.jsx` | The progress bar (CSS does it, with a JavaScript fallback) |
| `client/src/features/fx/SectionDots.jsx` | The dots on the right edge |
| `client/src/hooks/useActiveSection.js` | Which section you're reading |
| `client/src/pages/public/sections/Statement.jsx` | The scroll-lit sentence |
| `client/src/features/fx/VelocityMarquee.jsx` | The two giant lines of text |
| `client/src/pages/public/components/ProjectGallery.jsx` | The pinned sideways gallery |
| `client/src/hooks/useFlip.js` | Cards gliding when the filter changes |
| `client/src/hooks/useScrollProgress.js` | Turns scrolling into `--p`, from 0 to 1 |
| `client/src/lib/scrollFrame.js` | One shared frame for every scroll effect |
| `client/src/pages/public/sections/Hero.jsx` | Pauses the sunset when it's off screen |

---

## How it works

### The key idea: scroll progress as a number

Most of these effects use the same trick from Part 11. `useScrollProgress` works out how far you've scrolled through an element, from 0 (its top has just reached the top of the screen) to 1 (you've scrolled all the way through it), and writes it into the CSS variable `--p` on that element. CSS then turns `--p` into movement, colour or opacity. React never re-renders while you scroll.

### The progress bar, in pure CSS

New browsers can tie an animation to the scroll position instead of to time: a **scroll-driven animation**. No JavaScript at all:

```css
.scroll-progress {
  animation: scroll-grow linear both;
  animation-timeline: scroll(root block); /* 0% at the top of the page, 100% at the bottom */
}
@keyframes scroll-grow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
```

Chrome and Edge support it. For other browsers, `ScrollProgress.jsx` checks `CSS.supports('animation-timeline: scroll()')` and, if the answer is no, sets `--scroll` from JavaScript instead.

### Section dots

`useActiveSection` finds the last section (in page order) whose top has passed 45% of the way down the screen. That's the one you're reading. Its dot grows into a long bright dash, hovering a dot shows the section's name, and clicking glides there through `scrollToElement` (Part 21). The navbar uses the same hook to highlight its links. Large screens only.

### The statement: words that light up

The sentence is built from your profile and skills, so it's always true: your headline, "I build with" your first six skills, and whether you're open to work. The section is 220% of the screen tall, with the text sticky in the middle, so it stays put while you scroll through it. Each word gets its number `--i` and the word count `--n`, and one line of CSS does the maths:

```css
.statement-word {
  opacity: clamp(0.14, calc(var(--p, 0) * (var(--n) + 3) - var(--i)), 1);
}
```

As `--p` grows, word 0 brightens first, then word 1, and so on. Your skills are in the accent colour. This style is called **kinetic typography**.

### The velocity marquee

Each line holds its words twice, side by side. It slides left, and when it has slid exactly one copy's width it jumps back by that width. The second copy is then exactly where the first one started, so the jump is invisible and the loop never ends.

On every frame, the speed is a slow drift plus the scrolling speed:

```js
const speed = (40 + Math.min(velocity, 3000) * 0.35) * direction; // pixels per second
```

`velocity` is how fast the page is scrolling, smoothed so one jerky scroll doesn't make it twitch, and `direction` flips when you scroll up. The two lines move in opposite directions. The loop only runs while the band is on screen.

### The pinned gallery

The trick is a tall section with a sticky inside:

1. Measure how much wider the row of projects is than the screen. Call that `travel`.
2. Make the section `100svh + travel` tall, with an inside that is `position: sticky; top: 0`. While you scroll through the extra height, the inside stays pinned.
3. Slide the row left by `--p × travel`: `transform: translate3d(calc(var(--p) * -travel px), 0, 0)`.

Scrolling down by 1 pixel moves the row left by about 1 pixel, so vertical scrolling turns into sideways movement. Phones and calm mode get a normal sideways swipe list instead.

### FLIP: cards that glide

When you click a filter, the cards jump to new places in the grid. **FLIP** makes them glide instead:

- **First:** just before the filter changes, remember where each card is.
- **Last:** after React has updated the page, measure where each card is now.
- **Invert:** move each card back to where it was, instantly, with a `transform`.
- **Play:** animate that `transform` away, so the card glides to its new place.

```js
child.animate(
  [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
  { duration: 550, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
);
```

`animate()` is the browser's **Web Animations API**. Cards that just appeared grow in instead. The positions are measured relative to the grid, so it works even if the page scrolls in between.

### Keeping scrolling smooth

With all these effects on, the first version stuttered. A browser trace (DevTools > Performance) showed two causes.

**1. Layout thrashing.** Each effect measured the page (`getBoundingClientRect`, `scrollY`) and then wrote a style, one effect after another. A style change makes the browser's layout out of date, so the next effect's measurement forced it to lay out the whole page again, several times per frame. The fix is `lib/scrollFrame.js`: one scroll listener and one animation frame for every scroll effect, where **everyone measures first, and only then everyone writes**:

```js
function runFrame() {
  const measured = [...effects].map((effect) => [effect, effect.measure()]);
  for (const [effect, value] of measured) effect.apply(value);
}
```

`useScrollProgress`, the navbar, the section dots and the marquee all go through it. They also skip writing when nothing changed, and the marquee measures its width only when it actually changes (a `ResizeObserver`), never inside its animation.

**2. Animating what nobody can see.** The sunset's stars, clouds and waves kept animating after the hero had scrolled away. Chrome animates SVG on the main thread, so that cost time on every frame. And the hero re-rendered completely for every letter of its typing effect. Now an `IntersectionObserver` sets `data-paused` on the hero when it's off screen, and one CSS rule freezes its animations:

```css
[data-paused] *, [data-paused] *::after { animation-play-state: paused !important; }
```

The typing effect moved into its own tiny component, so only that line of text re-renders.

Together, these roughly doubled the frames per second while scrolling in a test browser without a graphics card, and the long freezes almost disappeared.

---

## Check that it works

- [ ] The bar at the top fills as you scroll, and the dots on the right follow along.
- [ ] The statement's words light up one by one, with your skills in the accent colour.
- [ ] The marquee speeds up when you scroll fast and changes direction when you scroll up.
- [ ] In Projects, **Gallery** pins the section and slides the projects sideways. On a phone it's a swipe list.
- [ ] Filters make the grid's cards glide instead of jump.
- [ ] In Calm mode, the statement is a normal paragraph and the gallery is a swipe list.

## If something goes wrong

| Problem | Fix |
|---|---|
| The progress bar doesn't move | Check that `ScrollProgress` is in `SiteOverlays.jsx`. In older browsers the JavaScript fallback needs JavaScript on. |
| The gallery stops before the last project | The track is measured when it first appears. Resize the window once, or check that the cover images have a fixed aspect ratio (they do in `ProjectGallery.jsx`). |
| Scrolling stutters after you add a new effect | Make sure it measures and writes through `onScrollFrame`, and doesn't read sizes after changing styles in the same frame. |

## Questions you might be asked

**What is a scroll-driven animation?** A CSS animation whose progress follows the scroll position instead of the clock, set with `animation-timeline: scroll()`. It needs no JavaScript.

**How does the pinned horizontal gallery work?** The section is made as tall as the screen plus the extra width of the row of projects. Its inside is sticky, and the scroll progress through the section moves the row sideways by up to that extra width.

**What is FLIP?** First, Last, Invert, Play: measure where elements were and where they are after a change, move them back instantly with a transform, then animate the transform away so they glide.

**What is layout thrashing, and how did you fix it?** Reading a size right after changing a style forces the browser to recalculate the layout. Doing that in turn for many elements recalculates it many times per frame. The fix is to do all the reads first and all the writes after, in one shared frame.

**How did you find the slow parts?** With a performance trace. It shows how much time each function, style recalculation and layout takes, which pointed at the measurements and at the off-screen animations.
