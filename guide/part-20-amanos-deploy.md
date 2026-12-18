# Part 20: AmanOS, and putting everything online

**At the end of this part** `/os` turns your portfolio into a desktop operating system, with a boot screen, desktop icons, a dock and windows you can drag, resize, minimise and maximise. And every feature from Parts 11 to 19 is live on your real site.

---

## Things you do by hand

### Try AmanOS

Open http://localhost:5173/os (or click the monitor icon in the navbar). Double-click **Projects**, then double-click a project. Open **Terminal** from the dock and type `open mern-portfolio`. Drag windows by their title bar, and resize them from the bottom-right corner. Change the wallpaper in **Settings**.

### Put the new features online

1. **Save your work to GitHub** (Part 10 has the details):

   ```bash
   git add .
   git commit -m "Add themes, blog, AI chat, live visitors, 2FA, 3D orbit and AmanOS"
   git push
   ```

   Render and Vercel both redeploy by themselves after a push.

2. **Render > your service > Environment.** Add the settings for the features you want. Leave out any you don't use:

   | Key | Value | Part |
   |---|---|---|
   | `ANTHROPIC_API_KEY` | your key from console.anthropic.com | 16 |
   | `CHAT_MODEL` | `claude-opus-5-5`, or `claude-haiku-5-5` for a much cheaper chat | 16 |
   | `GITHUB_TOKEN` | your read-only GitHub token, for the contribution graph | 15 |
   | `ALLOWED_ORIGINS` | your site's address, like `https://aman-pokhariya.vercel.app` | 17 |

   Saving makes Render restart the API with the new settings.

3. **Vercel**, only if your Render address isn't `aman-portfolio-api.onrender.com`: *Settings* > *Environment Variables* > add `VITE_LIVE_URL` = `wss://your-api-name.onrender.com/api/live`, then redeploy (Part 17).

4. **Turn on two-factor login on the live site:** log in at `https://<your-site>/admin`, open **Security** and follow Part 18. Save the recovery codes.

5. **Test the live site** with the checklist at the end of this part.

---

## The files in this part

| File | What it does |
|---|---|
| `client/src/features/os/OsPage.jsx` | The desktop: wallpaper, icons, windows, dock and menu bar together |
| `client/src/features/os/windowManager.js` | Every app's settings, and the reducer for all window actions |
| `client/src/features/os/OsWindow.jsx` | One window: dragging, resizing and its three buttons |
| `client/src/features/os/Dock.jsx` | The dock, with icons that grow under the pointer |
| `client/src/features/os/MenuBar.jsx` | The top bar: AmanOS menu, active app, live count, theme and clock |
| `client/src/features/os/BootScreen.jsx` | The start-up screen |
| `client/src/features/os/apps.jsx` | What each app shows: About, Projects, Terminal, Ask AI, GitHub… |

---

## How it works

### A page outside the site's frame

In `App.jsx`, `/os` is its own route, outside `PublicLayout`, so there's no navbar or footer. It's also lazy-loaded: visitors who never open AmanOS never download its code.

### The window manager is a reducer

All windows live in one list. Each window is plain data:

```js
{ id: 3, app: 'project', props: { slug: 'moon-animation' }, title: 'Moon Animation',
  x: 208, y: 116, width: 720, height: 620, z: 7, minimized: false, maximized: false }
```

Every change is an **action**, handled by one function, `windowReducer`:

| Action | What it does |
|---|---|
| `open` | brings an existing window forward, or creates a new one, stepped down and right from the last |
| `focus` | gives the window the highest `z`, so it's drawn on top |
| `move`, `resize` | new position or size, kept partly on screen and above a minimum size |
| `minimize`, `toggleMaximize`, `close` | what the three title-bar buttons do |

React's `useReducer` runs it: `dispatch({ type: 'move', id, x, y })`. Keeping every rule in one function makes window behaviour easy to follow and test. Some apps are **single**: opening About again just brings the About window forward. Project and post windows are told apart by their slug.

### Dragging with pointer events

Pointer events handle mouse, pen and touch with one set of code:

```js
onPointerDown: setPointerCapture, remember where the drag started
onPointerMove: dispatch({ type: 'move', x: start.x + dx, y: start.y + dy })
onPointerUp:   forget the drag
```

`setPointerCapture` keeps sending moves to the title bar even when a fast flick takes the pointer outside the window, so a window is never "dropped" mid-drag.

### Minimised windows stay alive

A minimised window is hidden with CSS, not removed. Its React state survives: the terminal keeps its history, the chat keeps its conversation, and a scrolled article keeps its place.

### Reusing the website's pieces

The apps are mostly the website's components in a window: `ChatPanel` from Part 16, `Terminal` from Part 14, `GitHubStats` from Part 15, the contact form from Part 9. One change: inside AmanOS, terminal commands like `open mern-portfolio` open a window instead of leaving the desktop. The terminal gets a different `onNavigate` function. The same trick turns the palette's "Open the terminal" into a terminal window.

### Small touches

- **Boot screen:** its "boot log" uses your real data ("Mounting /projects (3 found)"). It plays once per tab (sessionStorage), and any key skips it. *Restart AmanOS* in the menu plays it again.
- **Dock:** each icon's size depends on its distance from the pointer: `1 + max(0, 1 - distance / 110) * 0.5`, so icons grow smoothly as you pass.
- **Settings:** the theme and the wallpaper (your sunset illustration, a dusk gradient or a night sky). The wallpaper choice is remembered in localStorage.
- **Small screens:** a desktop with draggable windows doesn't suit a phone, so phones get a choice: back to the website, or open it anyway with every window full screen.

---

## The finished project, in one table

| Part | Feature | Main idea |
|---|---|---|
| 11 | Day/night themes, sunset parallax, bento grid | CSS variables, scroll progress in `--p`, CSS grid |
| 12 | Filters, drag-and-drop order, private analytics | optimistic updates, `bulkWrite`, `$inc` counters |
| 13 | Blog | the config-driven dashboard pays off |
| 14 | Command palette, terminal, secret moon | a shared store, fuzzy search, a pretend file system |
| 15 | GitHub stats | server-side caching in MongoDB, REST and GraphQL |
| 16 | AI chat | grounding a model in your data, prompt caching, limits |
| 17 | Live visitor counter | WebSockets, heartbeats, exponential backoff |
| 18 | Two-factor login | TOTP, JWT audience claims, hashed recovery codes |
| 19 | 3D orbit | three.js with React Three Fiber, lazy loading |
| 20 | AmanOS | a reducer as a window manager, pointer events |

### The security checklist, updated

Everything from Part 10, plus:

- [x] Optional two-factor login with replay protection and hashed recovery codes (Part 18)
- [x] Separate JWT audiences, so a half-finished login can't be used as a session (Part 18)
- [x] Risky security changes need the password again, with their own rate limit (Part 18)
- [x] The AI's API key stays on the server; per-visitor and daily limits cap the cost (Part 16)
- [x] The live connection checks the Origin header and caps connections per address (Part 17)
- [x] Visitor counts are plain numbers, never linked to a person (Parts 12 and 17)

---

## Check the live site

- [ ] The hero sets the sun as you scroll, by night and by day.
- [ ] Ctrl+K, the terminal (`), and the Konami code all work.
- [ ] The GitHub section shows your real repositories.
- [ ] Ask AI answers (if you added the key). Dashboard > Setup status shows it ticked.
- [ ] Two tabs on two devices show "2 people here now".
- [ ] A published post appears at `/blog`.
- [ ] Logging in asks for your 6-digit code.
- [ ] `/os` boots, and windows drag smoothly.
- [ ] Everything still works on your phone.

## If something goes wrong

| Problem | Fix |
|---|---|
| A new feature works locally but not online | Its setting is probably missing in Render's Environment. Dashboard > Setup status shows which. |
| The live count never shows online | See Part 17: `ALLOWED_ORIGINS` must match your address exactly, and `VITE_LIVE_URL` is needed if your Render name is different. |
| AmanOS windows are hard to use on a phone | Expected: they open full screen. AmanOS is meant for bigger screens. |

## Questions you might be asked

**How does the window manager work?** All windows are data in one list, and every change (open, move, focus, close) is an action handled by one reducer function, run by `useReducer`.

**How does a window come to the front?** Focusing gives it a `z` value one higher than any other window, and `z` becomes its CSS `z-index`.

**Why pointer events with pointer capture for dragging?** Pointer events cover mouse, pen and touch together, and pointer capture keeps the drag going even if the pointer moves faster than the window.

**Why don't minimised windows lose their content?** They're hidden with CSS rather than removed, so React keeps their state.

**What did you reuse between the website and AmanOS?** The chat, terminal, GitHub stats and contact form components. Only the terminal's navigation changes, so commands open windows instead of pages.
