# Part 24: Page transitions and the intro

**At the end of this part** changing page is animated. Click a project card and its cover image **flies** from the card to the top of the project page, while its title flies to the new title. The rest of the old page drifts away and the new one rises in. Blog posts do the same. Switching between day and night grows the new theme as a **circle** from the button you clicked.

And the first visit to the home page opens with an **intro**: the sunset logo draws itself, your name rises letter by letter, a counter runs to 100, and a curtain lifts to reveal the sunset.

---

## Things you do by hand

Nothing to set up. Open a project from the Projects section, then click **All projects**. Do the same with a blog post.

To see the intro again, open the site in a new tab: it plays once per tab. Click, press any key, or use **Skip intro** to jump straight in.

---

## The files in this part

| File | What it does |
|---|---|
| `client/src/lib/pageTransition.js` | `navigateWithTransition`: changes page inside a view transition |
| `client/src/components/TransitionLink.jsx` | A `<Link>` that uses it |
| `client/src/components/ScrollManager.jsx` | Tells the transition when the new page is ready |
| `client/src/pages/public/components/ProjectCard.jsx`, `PostCard.jsx` | Name their cover and title for the flight |
| `client/src/pages/public/ProjectDetail.jsx`, `PostDetail.jsx` | Use the same names, so the pieces land there |
| `client/src/lib/theme.js` | The circle when the theme changes |
| `client/src/features/fx/Preloader.jsx` | The intro |
| `client/src/index.css` | The transition and intro styles |

---

## How it works

### The View Transitions API

`document.startViewTransition(update)` is built into the browser, and it does a lot of work for you:

1. It takes a picture of the page as it is now.
2. It calls `update`, where you change the page.
3. It takes a picture of the new page.
4. It animates from the old picture to the new one: by default a cross-fade.

Elements can have a `view-transition-name`. If an element on the old page and an element on the new page have the same name, the browser animates that piece separately, from its old position and size to its new ones. That's a **shared element transition**:

```jsx
// in the project card
<div style={{ viewTransitionName: `cover-${slug}` }}> ...cover image... </div>

// on the project page
<div style={{ viewTransitionName: `cover-${slug}` }}> ...the same image, big... </div>
```

The slug makes each name unique, which is required: two elements on one page can't share a name. The titles are `inline-block`, because a name on text that wraps over two lines would cancel the transition.

The CSS chooses how the rest of the page moves: the old page fades out, drifts up and blurs, while the new one rises into place.

### Waiting for React

There's one problem. `startViewTransition` takes its "after" picture as soon as `update` finishes, but React Router changes the page a moment after `navigate()` is called. The picture would show the old page again.

So `update` returns a **promise** that only resolves when the new page is really on screen:

```js
document.startViewTransition(() => new Promise((resolve) => {
  finishWaiting = resolve;   // ScrollManager calls this when the new page is drawn
  navigate(to);
  setTimeout(resolve, 1200); // a safety net, so the screen never freezes
}));
```

`ScrollManager` runs a layout effect whenever the location changes, after the new page is in the DOM and after it has scrolled to the right place, and calls `pageCommitted()`, which resolves the promise. (React Router has its own `viewTransition` option, but it only works with its data routers, and this project uses the simpler `<BrowserRouter>`.)

`TransitionLink` is a normal `<Link>` whose click calls `navigateWithTransition`. Ctrl+click, middle-click and links that open in a new tab are left to the browser as usual. Browsers without the API, and calm mode, simply change page without the animation.

### The theme circle

`theme.js` uses the same API with a different animation. After the new theme's picture is ready, it animates a `clip-path` circle on the new picture, from 0 to the distance to the farthest corner of the screen, centred where you clicked:

```js
document.documentElement.animate(
  { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
  { duration: 600, pseudoElement: '::view-transition-new(root)' },
);
```

`data-vt="theme"` or `data-vt="page"` on `<html>` tells the CSS which kind of transition is running, so a theme change doesn't make the project covers fly about.

### The intro

`Preloader.jsx` shows only when all of these are true: the visitor is in Crazy mode, it's the home page, and this tab hasn't seen it yet (`sessionStorage`, which is forgotten when the tab closes).

- **The logo draws itself.** Each line has `pathLength="1"`, so its length counts as 1. With `stroke-dasharray: 1` and `stroke-dashoffset: 1` the line is hidden, and animating the offset to 0 draws it from end to end.
- **The name rises.** Each letter is an `inline-block` that starts below its line (`translateY(110%)`) inside a box with `overflow: hidden`, and slides up 40 ms after the letter before it.
- **The counter** eases toward 90 by itself, and only reaches 100 once the portfolio data has loaded and at least 1.5 seconds have passed, so the intro never ends on an empty page. After 2.8 seconds it finishes anyway.
- **The curtain** lifts by shrinking a `clip-path: inset()` from the bottom up.

---

## Check that it works

- [ ] Opening a project: the cover grows from the card to the top of the project page, and the title flies to its new place.
- [ ] **All projects** takes you back, landing exactly on the Projects section.
- [ ] A blog post's cover and title fly the same way.
- [ ] The theme button grows the new theme as a circle from the button.
- [ ] A new tab on the home page plays the intro once. A refresh in the same tab doesn't.
- [ ] In Calm mode there's no intro, and pages change instantly.

## If something goes wrong

| Problem | Fix |
|---|---|
| No animation between pages | The browser may not support view transitions yet. The site still works, just without the animation. |
| The console says a `view-transition-name` is duplicated | Two elements on the same page have the same name. Each name must include the slug. |
| The intro never shows | It only plays in Crazy mode, on the home page, once per tab. Open a new tab to see it again. |

## Questions you might be asked

**What is the View Transitions API?** A browser feature that takes pictures of the page before and after a change and animates between them. Elements with the same `view-transition-name` before and after are animated from their old place to their new one.

**Why does the update function return a promise?** React renders the new page a moment after `navigate()`. The promise makes the browser wait for the new page before taking the "after" picture.

**How does the theme circle work?** It's a view transition too: the new theme's picture is revealed with a `clip-path` circle that grows from the click position until it covers the whole screen.

**How does an SVG line draw itself?** With `stroke-dasharray` and `stroke-dashoffset`. The line is a single dash with an equally long gap, offset so only the gap shows, and animating the offset to 0 slides the dash into view.

**Why sessionStorage for the intro and not localStorage?** sessionStorage is forgotten when the tab closes. The intro greets each new visit once, without replaying on every refresh, and without remembering anything about the visitor long term.
