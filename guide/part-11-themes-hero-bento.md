# Part 11: Day and night themes, the sunset hero and the bento grid

**At the end of this part** your site has a sun and moon button that switches the whole colour scheme, a hero where scrolling sets the sun and brings out the stars, and an About section laid out as a "bento grid" of tiles.

---

## Things you do by hand

Nothing to install. Run `npm run dev`, open http://localhost:5173 and try it:

1. Scroll slowly from the top. The sun sinks into the sea, the sky turns to night, stars and the moon appear, and the text says *"The sun has set."*
2. Click the moon button in the navbar. The day theme grows out of the button as a circle. Scroll the hero again: by day, the afternoon turns into a sunset instead.
3. Refresh the page. Your theme choice is remembered.
4. Optional: in Dashboard > Profile, fill in **Pronouns**. They appear on your About photo, and the AI chat (Part 16) uses them.

---

## The files in this part

| File | What it does |
|---|---|
| `client/src/index.css` | The day colours, the chart colours, the sunset scene's colours and the new animations |
| `client/index.html` | A tiny script that applies your saved theme before the page appears |
| `client/src/lib/theme.js` | Reads, saves and switches the theme, with the growing-circle animation |
| `client/src/hooks/useTheme.js` | Lets a component know the current theme |
| `client/src/components/ThemeToggle.jsx` | The sun and moon button |
| `client/src/features/hero/SunsetScene.jsx` | The layered sunset, drawn as one SVG |
| `client/src/hooks/useScrollProgress.js` | Turns scrolling into a number from 0 to 1 |
| `client/src/pages/public/sections/Hero.jsx` | The pinned hero that drives the scene |
| `client/src/pages/public/sections/About.jsx` | The bento grid |

---

## How it works

### One theme, two sets of values

Since Part 5, every colour comes from a variable: `bg-ink-950` means "use `--color-ink-950`". The day theme doesn't touch a single component. It just gives the same variables different values when `<html>` has `data-theme="day"`:

```css
:root[data-theme="day"] {
  --color-ink-950: #faf5ee; /* the page: dark navy by night, cream by day */
  --color-ink-100: #1d1915; /* the main text: almost white by night, almost black by day */
  --color-accent: #b45309;  /* a darker amber, so it's readable on cream */
  --color-white: #1d1915;   /* see below */
}
```

**The "white" trick.** The night design draws thin borders as `border-white/10`, which means white at 10%. On cream, white lines are invisible. So by day, "white" becomes the dark text colour, and `border-white/10` becomes a dark line at 10%. One line fixed hundreds of borders.

Anything that sits on a fixed dark background in both themes, like the photo caption or AmanOS's desktop icons, uses a literal colour such as `text-[#fffaf2]` instead, so it never changes.

### Remembering the choice without storing visitor data

`theme.js` saves `day` or `night` in `localStorage`, which lives only in the visitor's own browser. The server never sees it, so the "no visitor data" promise holds.

React only starts after the page's JavaScript downloads. If we waited for React to apply the theme, a day-theme visitor would see a dark flash first. So `index.html` has a tiny script that runs before anything is drawn:

```html
<script>
  var savedTheme = localStorage.getItem('portfolio:theme');
  document.documentElement.dataset.theme = savedTheme === 'day' ? 'day' : 'night';
</script>
```

### The growing circle

Modern browsers have a **View Transitions API**. `document.startViewTransition()` takes a screenshot of the old page, applies your change, and lets you animate between the two. We animate a `clip-path` circle from the button's position until it covers the screen. Browsers without the API, and visitors who turned on "reduce motion", just get an instant switch.

### The sunset scene: parallax

The scene is one SVG with layers: sky, stars, moon, sun, clouds, birds, sea, distant mountains, rock spires, the island with its pagoda, the boat, and dark rocks in front. Each layer moves a different distance as you scroll:

| Layer | Moves | Why |
|---|---|---|
| Distant mountains | 10 px | far things barely move |
| Rock spires | 25 px | |
| Island | 45 px | |
| Boat | 55 px | |
| Front rocks | 150 px | near things move the most |

That difference is **parallax**, the same effect you see from a train window: nearby trees rush past while far hills crawl. It makes a flat picture feel deep.

### Scroll progress in one CSS variable

The hero section is 175% of the screen's height, and its inside is `position: sticky`, so the scene stays pinned while you scroll through the extra 75%. `useScrollProgress` measures how far through that you are and writes it into a CSS variable:

```js
const progress = Math.min(1, Math.max(0, -box.top / scrollable));
element.style.setProperty('--p', progress.toFixed(4));
```

Everything else is CSS reading `--p`:

```jsx
<g style={{ transform: 'translateY(calc(var(--p, 0) * var(--sun-drop)))' }}>  {/* the sun sinks */}
```

```css
--sky-top: color-mix(in oklab, var(--sky-top-a), var(--sky-top-b) calc(var(--p, 0) * 100%));
```

`color-mix()` blends two colours. At `--p: 0` the sky is 100% sunset purple; at `--p: 1` it's 100% night blue. Each theme sets its own start and end colours, which is why the day theme goes from afternoon to sunset while the night theme goes from sunset to night.

**Why not React state?** Scrolling fires dozens of events a second. Re-rendering the hero each time would stutter. Writing one CSS variable, at most once per screen refresh thanks to `requestAnimationFrame`, lets the browser do the work.

### Accessibility

- With "reduce motion" turned on, the hero isn't pinned and the scene stays still.
- The scene is decorative (`aria-hidden`). Screen readers get your name, headline and buttons as normal.
- A soft wash behind the text keeps it readable over any part of the sky. It fades out as the text fades.

### The bento grid

A bento box is a lunch box with compartments of different sizes. Our About section is a CSS grid of 4 columns on large screens, where tiles span 1 or 2 columns and rows:

```jsx
<div className="grid grid-flow-dense gap-4 sm:grid-cols-2 lg:grid-cols-4">
  <PhotoTile />                                      {/* 1 column, 2 rows */}
  <Reveal className="sm:col-span-2 lg:row-span-2">   {/* your bio: 2 columns, 2 rows */}
```

`grid-flow-dense` lets small tiles fill holes left by big ones. The action tiles (Ask the AI, Terminal, AmanOS, Copy email) share one row. Some only appear when they apply, so their widths are worked out from how many there are, and the row is never left with a hole.

---

## Check that it works

- [ ] Scrolling the hero sets the sun; scrolling back up makes it rise again.
- [ ] The theme button switches every part of the site, including the dashboard and toasts.
- [ ] After a refresh, the chosen theme loads with no flash of the other one.
- [ ] On your phone, the hero text is readable and the sunset fills the screen.
- [ ] The About tiles line up with no gaps, with and without an education entry.

## If something goes wrong

| Problem | Fix |
|---|---|
| A border or text is invisible in the day theme | It probably uses a fixed colour like `#e9eff5`. Use a theme colour like `text-ink-100` instead, or `text-[#fff]` if it sits on a fixed dark background. |
| The hero doesn't move when you scroll | Your system has "reduce motion" turned on (Windows: Settings > Accessibility > Visual effects > Animation effects). That's deliberate. |
| The theme flashes on load | Check that the script in `client/index.html` is still in `<head>`, before the page's own script. |

## Questions you might be asked

**How does the theme switch work?** All colours are CSS variables. The day theme redefines them under `[data-theme="day"]`, so one attribute on `<html>` recolours the whole site.

**Where is the theme saved? Isn't that visitor data?** In `localStorage`, inside the visitor's browser. It's never sent to the server, so nothing about the visitor is stored by the site.

**What is parallax?** Layers moving at different speeds as you scroll: near things move more than far things, which creates a feeling of depth.

**Why use a CSS variable instead of React state for the scroll effect?** Scroll events fire many times a second. Updating a CSS variable avoids re-rendering React, so the animation stays smooth.

**What does `position: sticky` do?** The element scrolls normally until it reaches its `top` value, then stays there until its parent scrolls away. It's how the hero stays pinned.

**What is `color-mix()`?** A CSS function that blends two colours by a percentage. We use the scroll progress as the percentage.
