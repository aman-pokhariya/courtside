# Part 14: The command palette, the terminal and the secret moon

**At the end of this part** visitors can press **Ctrl+K** to search everything, press **`** (the key left of 1) to open a terminal and explore your portfolio with commands, and find a hidden moon.

---

## Things you do by hand

Nothing to set up. Try them:

1. Press **Ctrl+K** (⌘K on a Mac) and type `moon`. Use ↑ ↓ and Enter.
2. Press **`** and type: `help`, `ls`, `cd projects`, `ls`, `cat moon-animation.md`, `neofetch`, `sudo hire me`.
3. Press **Tab** while typing a command or file name: it completes it.
4. Type the Konami code anywhere on the site: ↑ ↑ ↓ ↓ ← → ← → B A.

---

## The files in this part

| File | What it does |
|---|---|
| `client/src/lib/uiStore.js` | Remembers which pop-up is open, so any part of the site can open one |
| `client/src/components/SiteOverlays.jsx` | Puts the pop-ups on every public page, and listens for the shortcuts |
| `client/src/features/palette/CommandPalette.jsx` | The search box, its items and the fuzzy search |
| `client/src/features/terminal/commands.js` | Every terminal command, and the pretend files |
| `client/src/features/terminal/Terminal.jsx` | The terminal screen: output, prompt, history and Tab |
| `client/src/features/terminal/TerminalOverlay.jsx` | The terminal as a pop-up window |
| `client/src/features/easter-egg/FlyingMoon.jsx` | The Konami code and the flying moon |

---

## How it works

### A tiny shared store

The palette can be opened by Ctrl+K, a navbar button, the hero hint and AmanOS. The terminal can be opened from the palette, the ` key, a button and a bento tile. Passing "open it" props through all those components would be messy, so `uiStore.js` keeps one small object outside React:

```js
let state = { palette: false, terminal: false, chat: false, moonLaunches: 0 };
export const ui = { openPalette: () => update({ palette: true }), /* ... */ };
```

Components read it with `useUi((state) => state.palette)`, built on React's `useSyncExternalStore`, which re-renders them when it changes. It's the same idea as Redux or Zustand, in about 30 lines.

### Keyboard shortcuts

`SiteOverlays.jsx` listens for keys on the whole window:

```js
if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') ui.openPalette();
else if (event.key === '`' && !isTyping(event.target)) ui.openTerminal();
```

`isTyping` stops the ` key from opening the terminal while someone types in the contact form. `event.preventDefault()` stops the browser's own Ctrl+K (in some browsers it focuses the address bar).

### Fuzzy search

You can type `mnan` and still find **M**oo**n** **An**imation. The letters must appear in order, but not next to each other. Each match scores points, with extra points for letters in a row and letters at the start of a word:

```js
score += 1 + streak * 2 + (wordStart ? 3 : 0);
```

The results are sorted by score. That's the same idea VS Code uses for "Go to file".

**Accessibility:** the search box is a `combobox` and the list a `listbox`, and `aria-activedescendant` tells screen readers which item is highlighted while focus stays in the box.

### The terminal's pretend files

There are no real files. `commands.js` builds a little folder tree from your portfolio data every time:

```js
'~':          ['about.md', 'skills.txt', 'contact.txt', 'resume.pdf', 'projects/', 'blog/'],
'~/projects': projects.map((project) => `${project.slug}.md`),
```

So when you add a project in the dashboard, `ls projects` lists it. `cd` changes a `cwd` (current folder) value, and `resolvePath` understands `..` and `~` like a real shell.

A command returns the lines to print. A line can be plain text, or pieces with a colour (`{ text, tone: 'accent' }`) or a link (`{ text, href }`). The terminal turns those into React elements. It never inserts HTML strings, so nothing typed can inject code.

**Commands can be async.** `github` and `ask` fetch from the API. The terminal shows "working" and waits for the answer.

**History and completion.** Every command you run goes into `history`. ↑ and ↓ move through it. Tab finds names that start with what you typed: one match is completed, several are listed, like bash.

### The moon

`useKonamiCode` remembers how far into the sequence you are, and resets when a wrong key comes. The moon's curved flight uses two animations at once: one moves it sideways at a steady speed, the other moves it up quickly then slowly. Together they draw an arc.

---

## Check that it works

- [ ] Ctrl+K opens the palette on every public page, and Escape closes it.
- [ ] Typing ` inside the contact form types a ` instead of opening the terminal.
- [ ] `cd projects` then `cat <tab>` completes a project file name.
- [ ] `open moon-animation` closes the terminal and opens that project.
- [ ] The Konami code shows the moon and a toast.

## If something goes wrong

| Problem | Fix |
|---|---|
| Ctrl+K opens the browser's search instead | Click on the page first, so the page (not the address bar) has focus. |
| The ` key does nothing | Some keyboard layouts put ` elsewhere or need two presses. Use the >_ button in the navbar. |

## Questions you might be asked

**How does the palette search work?** A fuzzy match: the typed letters must appear in order in the label, and matches in a row or at the start of words score higher.

**Why a shared store instead of props?** Many unrelated components open the same pop-ups. A small store outside React, read with `useSyncExternalStore`, avoids passing callbacks through every layer.

**Is the terminal safe? Could someone type something harmful?** Commands only read your public portfolio data. Output is built as React elements, never as raw HTML, so typed text can't inject scripts.

**What does `event.preventDefault()` do here?** It stops the browser's default action for that key, like Ctrl+K focusing the address bar.
