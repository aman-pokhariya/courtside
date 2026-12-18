# Part 21: Crazy or calm, the motion system

**At the end of this part** every visitor chooses how wild the site is. A ⚡ button in the navbar opens the **FX panel**. **Crazy** turns on everything in Parts 21 to 25: smooth scrolling, the custom cursor, the scroll effects and the canvas fun. **Calm** gives a quiet, still site. The mouse wheel now glides the page instead of jumping it, thanks to a small library called **Lenis**. If the visitor's device asks for reduced motion, the site always stays calm.

---

## Things you do by hand

Nothing to set up. Click ⚡ in the navbar and switch between Crazy and Calm. On a phone the same settings are at the bottom of the ☰ menu. In the terminal, try `fx`, `fx calm` and `fx crazy`.

**Optional:** new visitors start in Crazy. If you'd rather they start calm, change `motion: 'crazy'` to `motion: 'calm'` in `DEFAULTS` at the top of `fxStore.js`.

**Online:** nothing new to configure for Parts 21 to 25. They're all in the website's code, so pushing to GitHub is enough: Vercel rebuilds the site with them.

---

## The files in this part

| File | What it does |
|---|---|
| `client/src/features/fx/fxStore.js` | The visitor's effect settings, saved in their browser |
| `client/src/features/fx/FxPanel.jsx` | The ⚡ button and its panel, and the same settings for the phone menu and AmanOS |
| `client/index.html` | Sets crazy or calm before the page is drawn, so nothing flashes |
| `client/src/features/fx/SmoothScroll.jsx` | Switches Lenis on and off |
| `client/src/lib/scroll.js` | The one place where code scrolls the page |
| `client/src/components/ScrollManager.jsx` | Goes to the top, or to a `#section`, when the page changes |
| `client/src/index.css` | The calm-mode rules near the end |
| `client/src/features/terminal/commands.js` | The `fx` and `sound` commands |

---

## How it works

### One small store for the settings

`fxStore.js` keeps five settings: `motion` (`'crazy'` or `'calm'`), `smooth`, `cursor`, `sound` and `ambient`. They're saved in **localStorage** under `portfolio:fx`, in the visitor's own browser only, just like the theme in Part 11. Nothing is sent to the server, so this stays a site that stores nothing about visitors.

It's built like the chat store from Part 16: a plain object plus a list of listeners. Components read it with React's `useSyncExternalStore` hook, wrapped in `useFx()`:

```js
const { crazy, calm, sound } = useFx();
```

When a setting changes, every component that called `useFx()` re-renders with the new values.

### Reduced motion always wins

Movement on screen can make some people dizzy or sick, so phones and computers have a "reduce motion" setting (on Windows: Settings > Accessibility > Visual effects > Animation effects). A website can read it:

```js
window.matchMedia('(prefers-reduced-motion: reduce)').matches
```

When it's on, `calm` is always true, whatever the visitor saved, and the FX panel explains why. The store also listens for changes, so switching the setting on calms an open page straight away.

### Telling CSS: data-motion

The store writes `data-motion="crazy"` or `data-motion="calm"` on the `<html>` element. That lets plain CSS switch effects on and off:

```css
html[data-motion="crazy"] .aurora-blob { animation: aurora 26s ease-in-out infinite alternate; }
html[data-motion="calm"] .reveal { opacity: 1; transform: none; }
```

Calm mode's rules near the end of `index.css` make every hidden-until-scrolled element visible at once and cut all animations to almost zero length. A small script in `index.html` sets `data-motion` before React even starts, the same trick the theme uses, so a calm visitor never sees one frame of animation.

### Smooth scrolling with Lenis

A mouse wheel normally moves the page in jumps of about 100 pixels. **Lenis** catches the wheel and moves the page a little on every frame toward where it should end up. Each frame it covers 10% of the distance that's left, so it starts fast and lands gently. That's called **lerp** (linear interpolation):

```js
new Lenis({
  autoRaf: true,              // Lenis runs its own animation loop
  lerp: 0.1,                  // 10% of the way each frame: lower feels floatier
  anchors: true,              // links to #sections glide too
  allowNestedScroll: true,    // boxes with their own scrollbar still scroll themselves
  stopInertiaOnNavigate: true,
});
```

- Lenis is only downloaded when it's switched on: `import('lenis')` puts it in its own 5 KB file.
- Touch scrolling on phones stays native, because phones already scroll smoothly.
- An element with `data-lenis-prevent` (the terminal, the chat, the palette's list) is left alone, so the wheel scrolls that box, not the page behind it.

### One door for scrolling: lib/scroll.js

With Lenis on, Lenis must know about every scroll. If some code called `window.scrollTo` directly, Lenis and the browser would disagree about where the page is. So all the code scrolls through `scrollToTop()` and `scrollToElement()` in `lib/scroll.js`, which use Lenis when it's on and the browser when it's off.

Two things that were learned the hard way:

- **Lenis measures the page only every 250 ms**, and never scrolls past the end it knows about. Right after a page change, the page is suddenly much longer, so `scrollToElement` calls `lenis.resize()` first.
- **No offset in the code.** `scroll-margin-top: 5rem` on every section in `index.css` keeps its title clear of the navbar. Lenis and the browser both respect it.

### ScrollManager: always land in the right place

- A new page without `#`: jump to the top before the browser paints (`useLayoutEffect`), so the jump is never seen.
- A link to `/#projects` from another page jumps straight there. On the same page, it glides.
- If the section isn't there yet (data still loading), it looks again every 100 ms, for up to 3 seconds.
- For 2.5 seconds after a jump, if the page grows above the section (the GitHub stats finishing loading, say), it jumps again, until the visitor starts scrolling.

---

## Check that it works

- [ ] ⚡ opens the panel. Calm freezes the drifting aurora and turns off the custom cursor and the smooth scrolling. Crazy brings them back. After a refresh, your choice is remembered.
- [ ] With Windows' "Animation effects" off, the panel says "Your device asks for reduced motion" and the site stays calm.
- [ ] The mouse wheel glides. The terminal and the chat still scroll on their own.
- [ ] Open a project and click **All projects**: you land exactly at Projects. Open `http://localhost:5173/#contact` in a new tab: you land at Contact.

## If something goes wrong

| Problem | Fix |
|---|---|
| The page jumps back by itself while scrolling | Some code scrolls with `window.scrollTo`. Use `scrollToTop` or `scrollToElement` from `lib/scroll.js` instead. |
| A box with its own scrollbar won't scroll with the wheel | Add `data-lenis-prevent` to it. |
| Something still moves in calm mode | Check `useFx().calm` in its component, or add a rule for it in the calm section of `index.css`. |

## Questions you might be asked

**Why let visitors turn the animations off?** Motion is fun, but it can make some people dizzy, it distracts others, and it uses battery. The accessibility guidelines (WCAG 2.3.3, "Animation from Interactions") ask for a way to turn non-essential motion off. Calm mode is that switch, and the system's reduce-motion setting turns it on automatically.

**What is `prefers-reduced-motion`?** A CSS media feature that tells a website whether the visitor turned on "reduce motion" in their system settings. JavaScript reads it with `matchMedia`.

**How does smooth scrolling work?** Lenis stops the wheel from jumping the page and moves it a fraction of the remaining distance on every frame (lerp), so it eases to a stop.

**Why does all the code scroll through one file?** With Lenis on, a scroll that goes around it makes Lenis and the browser disagree about the position, and the page jumps. One helper keeps them in sync.

**What does `useSyncExternalStore` do?** It lets React components read data that lives outside React, here the effect settings, and re-render them whenever that data changes.
