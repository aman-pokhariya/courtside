# Part 12: Project filters, drag-and-drop order and private analytics

**At the end of this part** visitors can filter your projects by technology, featured projects get a bigger card, you can drag projects and skills into order in the dashboard, and your dashboard shows how many people visit and which projects they open, without storing anything about who they are.

---

## Things you do by hand

1. Open http://localhost:5173/#projects and click a technology chip like **React**. Only projects that use it stay.
2. In the dashboard, open **Projects**. Grab the ☰ handle on the left of a row and drag it up or down. The new order saves by itself and shows on the site.
   - With a keyboard: press Tab until a handle is focused, press **Space** to pick it up, the arrow keys to move it, and **Space** again to drop it.
3. Open a few project pages in a new tab, then look at the dashboard's **Visitors** card.

---

## The files in this part

| File | What it does |
|---|---|
| `client/src/pages/public/sections/Projects.jsx` | Filter chips, the Grid / Orbit 3D switch, featured cards |
| `client/src/pages/public/components/ProjectCard.jsx` | The wider card for featured projects |
| `client/src/pages/admin/ResourceList.jsx` | Drag-and-drop with dnd-kit |
| `server/src/controllers/crudFactory.js` | The new `reorder` action |
| `server/src/models/DailyStat.js` | One document per day with anonymous totals |
| `server/src/controllers/analytics.controller.js` | Adds 1 to a view or visit counter |
| `client/src/hooks/useCountOnce.js` | Counts once per browser tab |
| `server/src/controllers/dashboard.controller.js` | The numbers for the Visitors card |
| `client/src/pages/admin/components/VisitsChart.jsx` | The 30-day column chart |
| `client/src/pages/admin/components/TopViewed.jsx` | The most-viewed bars |
| `client/src/components/charts/ChartParts.jsx` | Tooltips and "Show as table", shared by every chart |

---

## How it works

### Filters are just a `filter()`

The chips are the technologies used most across your projects. Clicking one stores it in state, and the list shown is filtered:

```js
const shown = filter ? projects.filter((project) => project.techStack?.includes(filter)) : projects;
```

No new request is made: the projects are already on the page. A hidden `aria-live` message tells screen reader users how many projects are now shown.

### Featured projects

`featured` used to sort projects to the front. Now that you choose the order by dragging, it only changes the look: a badge and a card that is 2 columns wide (and 2 rows tall on large screens). `PROJECT_SORT` is now just `{ order: 1, createdAt: -1 }`.

### Drag and drop with dnd-kit

[dnd-kit](https://dndkit.com) is a React library for drag and drop that works with a mouse, touch and the keyboard, and announces each move to screen readers. Each row uses `useSortable`, which gives it the drag handle's event listeners and a `transform` that moves it while you drag.

When you drop, the list is reordered in the browser straight away, then saved:

```js
const moved = arrayMove(items, fromIndex, toIndex);
queryClient.setQueryData(listKey, moved);     // show the new order now ("optimistic update")
reorder.mutate(moved.map((item) => item._id)); // then tell the server
```

If saving fails, the list is reloaded from the server, so it never shows an order that wasn't saved.

On the server, `PUT /api/admin/projects/reorder` receives every id in the new order. One `bulkWrite` call sets each `order` to its position, in a single trip to MongoDB:

```js
await Model.bulkWrite(ids.map((id, index) => ({
  updateOne: { filter: { _id: id }, update: { $set: { order: index + 1 } } },
})));
```

The route is declared **before** `/:id`, or Express would think "reorder" was an id.

### Counting without tracking

This is the interesting design problem: how do you know which projects people look at, while keeping your promise to store nothing about visitors?

**Store numbers, not people.** A view adds 1 to the project's `views` field. A visit adds 1 to today's `DailyStat` document:

```js
await DailyStat.updateOne({ day: todayKey() }, { $inc: { visits: 1 } }, { upsert: true });
```

That's all. No IP address, no cookie, no browser details, no time of day. A test checks that a `DailyStat` document contains only the day and the totals.

- **`$inc`** adds inside MongoDB itself, so two visitors counted at the same moment can't overwrite each other's count.
- **`upsert: true`** creates today's document the first time it's needed.

**Once per tab.** `useCountOnce.js` remembers in `sessionStorage` that this tab already counted, so refreshing doesn't count again. `sessionStorage` lives in the browser and is forgotten when the tab closes.

**Private.** View counts are never sent to visitors: the public routes use `.select('-views')`. Only the dashboard sees them.

**Why a POST?** Public `GET` answers are cached by Vercel's CDN (Part 10), so a counter on a `GET` would only count when the cache missed. A `POST` is never cached.

### The charts

The Visitors card follows a few charting rules:

- **One big number leads**: visits in the last 30 days.
- **One series, one colour.** Every column is the same orange, because they're all "visits". The height shows the number.
- **Thin columns with gaps**, quiet gridlines, and a number only on the busiest day, so the chart stays calm.
- **Hover or focus a column** for its exact number and date.
- **"Show as table"** shows the same numbers as a table, for screen readers and anyone who prefers text.

The colours were checked with a colour-blindness tool against both themes' card colours. They live in `index.css` as `--viz-1` to `--viz-6`.

---

## Check that it works

- [ ] Clicking a filter chip shows only matching projects, and "All" brings them back.
- [ ] Dragging a project in the dashboard changes its order on the website.
- [ ] Opening a project page adds 1 view in the dashboard. Refreshing that page doesn't add another.
- [ ] `npm test` passes, including "counts daily visits as a plain number".

## If something goes wrong

| Problem | Fix |
|---|---|
| The order snaps back after a drag | Look at the toast. The server refused the save, often because the session expired. Log in again. |
| Views stay at 0 | Counting happens once per tab. Open the project in a new tab or a private window. |
| The project order on the site didn't change | The site may still show the CDN copy for up to a minute online. Locally it's instant. |

## Questions you might be asked

**How do you count views without storing visitor data?** Each view adds 1 to a number with MongoDB's `$inc`. No IP, cookie or identifier is saved, so the counts can't be linked to anyone.

**What is an optimistic update?** Showing the result of an action before the server confirms it, then undoing it if the server refuses. It makes the dashboard feel instant.

**Why is the reorder route declared before `/:id`?** Express matches routes in order. `/projects/reorder` would otherwise match `/projects/:id` with the id "reorder".

**What does `bulkWrite` do?** It sends many updates to MongoDB in one request instead of one request each.

**Why do the counters use POST?** GET answers are cached by the CDN, so a GET counter would miss most visits. POST requests are never cached.
