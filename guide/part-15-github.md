# Part 15: Live GitHub stats

**At the end of this part** your home page has an "On GitHub" section with your repositories, followers, a languages bar, your recently updated repositories and, with a token, the green-squares contribution graph. It updates itself a few times a day.

---

## Things you do by hand

1. Make sure Dashboard > Profile > **GitHub** has your profile link, like `https://github.com/aman-pokhariya`. That's all the section needs.
2. **Optional: the contribution graph.** GitHub only shares it with a token.
   1. On GitHub: your photo > **Settings** > **Developer settings** > **Personal access tokens** > **Fine-grained tokens** > **Generate new token**.
   2. Name it `portfolio`, set an expiry (a year is fine), and under **Repository access** choose **Public repositories (read-only)**. Don't add any permissions.
   3. Copy the token and add it to `server/.env`:

      ```
      GITHUB_TOKEN=github_pat_...
      ```

   4. Restart `npm run dev`. Add it in Render's Environment too when you deploy.

The token can only read public information, so even if it leaked it couldn't change anything. Still, keep it out of Git like every other key.

---

## The files in this part

| File | What it does |
|---|---|
| `server/src/services/github.js` | Asks GitHub, works out the numbers, and keeps a copy |
| `server/src/models/CacheEntry.js` | Where the copy is kept, in MongoDB |
| `server/src/controllers/github.controller.js` | `GET /api/public/github` |
| `client/src/features/github/GitHubStats.jsx` | The section's content, also used by AmanOS |
| `client/src/features/github/LanguageBar.jsx` | The languages bar and its legend |
| `client/src/features/github/ContributionGraph.jsx` | The green squares (blue here, to match the site) |
| `client/src/pages/public/sections/GitHub.jsx` | Loads the stats when you scroll near |
| `client/src/hooks/useInView.js` | Tells a component when it's near the screen |

---

## How it works

### Why the server asks GitHub, not the browser

The browser could call GitHub's API directly, but without a token GitHub allows only **60 requests an hour per IP address**, and the token must never be in browser code. So our server asks GitHub, and the website asks our server.

### The copy in MongoDB

Even 60 an hour is too few if every visitor triggers a request, and Render shares its IP addresses with other people's apps. So the server keeps a copy for 6 hours:

```js
const cached = await CacheEntry.findOne({ key });
if (cached && Date.now() - new Date(cached.fetchedAt).getTime() < FRESH_FOR_MS) return cached.value;
```

The copy lives in MongoDB, not in a variable, because Render's free server forgets its memory every time it falls asleep (Part 10). On top of that, Vercel's CDN keeps the answer for 10 minutes, so most visitors never even reach the server.

Two more safety nets:

- **If GitHub is down**, the old copy is served instead of an error.
- **If two visitors arrive at the same moment**, they share one request to GitHub (the `inFlight` map) instead of starting two.

### What's asked

| Request | Gives |
|---|---|
| `GET /users/aman-pokhariya` | public repositories, followers, join date |
| `GET /users/aman-pokhariya/repos` | every repository: stars, forks, main language, last update |
| `GET /repos/.../languages` (×12) | bytes of code per language, for the 12 most recently updated repositories |
| GraphQL `contributionsCollection` (token only) | a year of daily contribution counts |

Forks are skipped (they're other people's code), and archived repositories don't appear in "Recently updated". If the languages requests fail, the bar falls back to counting each repository's main language, and its caption says so.

**GraphQL** is a different style of API where you send one query describing exactly the fields you want:

```graphql
user(login: $login) {
  contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { date contributionCount contributionLevel } } } }
}
```

### Loading only when needed

The section asks the API only when you scroll within 300px of it. `useInView` uses an `IntersectionObserver`, and TanStack Query's `enabled` option waits for it:

```js
const inView = useInView(ref);
const github = useGithub(inView);   // useQuery({ ..., enabled: inView })
```

If there's no GitHub link, or GitHub can't be reached, the section quietly disappears.

### The two charts

**Languages: a stacked bar** shows parts of a whole. Each language has a colour by its position (most-used first), with a 2px gap between neighbours so they stay distinct even for colour-blind visitors. The legend shows each name and percentage as text, and "Show as table" gives the same numbers as a table. A small language that falls into "Other" is always grey.

**Contributions: a heatmap**, one square per day: columns are weeks and rows are weekdays. It uses **one colour** in four strengths, brighter (by night) or darker (by day) meaning more, because "how much" reads best as one colour getting stronger. Hover a square for the exact number and date. "Show as table" lists the total for each month.

---

## Check that it works

- [ ] http://localhost:5173/api/public/github shows your real repositories as JSON.
- [ ] A second request is instant: it came from the copy.
- [ ] With `GITHUB_TOKEN` set, the contribution graph appears and the fourth tile says "Contributions this year".
- [ ] The repository dots use the same colours as the languages bar.

## If something goes wrong

| Problem | Fix |
|---|---|
| The section doesn't appear | Check the GitHub link in your profile, then open `/api/public/github`. "No user called…" means the username is wrong. |
| `GitHub stats are not available right now` | GitHub refused, often the 60-an-hour limit on a shared network. Add `GITHUB_TOKEN`, or wait an hour. |
| No contribution graph even with a token | The token may have expired or been typed wrong. A "classic" token with no scopes ticked also works. Restart the server after changing `.env`. |
| You changed a repository but the site still shows the old version | The copy is refreshed every 6 hours. That's on purpose. |

## Questions you might be asked

**Why not call GitHub from the browser?** Without a token the limit is 60 requests an hour per visitor network, and a token can't be put in browser code because anyone could read it.

**What is caching, and where does it happen here?** Keeping a copy of an answer to reuse. Here it happens twice: MongoDB keeps GitHub's answer for 6 hours, and Vercel's CDN keeps our API's answer for 10 minutes.

**Why keep the copy in MongoDB instead of memory?** The free Render server restarts after sleeping, which empties its memory. The database survives restarts.

**What's the difference between REST and GraphQL?** REST has one URL per resource, and you get fixed fields. GraphQL has one URL, and each query lists exactly the fields it wants.

**Why one colour for the heatmap but many for the languages?** The heatmap shows amounts, which read best as one colour getting stronger. The languages are different things, so each needs its own colour.
