# Part 10: Polish and deploy

**At the end of this part** your portfolio is live on the internet for free: the website on Vercel, the API on Render and the data on MongoDB Atlas. You can share the link and log in to your dashboard from any device.

---

## Things you do by hand

Do these in order. The whole thing takes about 30 minutes.

### 1. Save your work to GitHub

Check that your secrets aren't about to be uploaded:

```bash
git status
```

`server/.env` must **not** appear in the list. Then commit and push the branch:

```bash
git add .
git commit -m "Rebuild portfolio with the MERN stack"
git push -u origin mern-rebuild
```

On GitHub, open a **Pull Request** from `mern-rebuild` into `main`, read through the changes and **merge** it. Your old site keeps working, because the `docs/` folder that GitHub Pages serves is untouched.

### 2. Let Render reach your database

In MongoDB Atlas: *Network Access* > *Add IP Address* > **Allow access from anywhere** (`0.0.0.0/0`) > *Confirm*.

Render's free plan has no fixed IP address, so Atlas can't allow just Render. Your database user's long random password is what protects the data now, so never share your connection string.

### 3. Deploy the API on Render

1. Sign up at https://render.com with your GitHub account.
2. Click **New** > **Blueprint**, connect your GitHub account if asked, and pick the **Portfolio** repository and the **main** branch.
3. Render reads `render.yaml` and shows one service, `aman-portfolio-api`. It asks you for the values marked `sync: false`. Paste the same values you have in `server/.env`:
   - `MONGODB_URI`
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `RESEND_API_KEY`, `CONTACT_TO_EMAIL`
   - `ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `ALLOWED_ORIGINS`: these belong to Parts 15 to 17. If you haven't reached them yet, leave them empty and add them later in *Environment*.

   You don't paste `JWT_SECRET`: Render generates a new random one.
4. Click the button to deploy (Render calls it *Deploy Blueprint* or *Apply*). The first build takes a few minutes.
5. When it says **Live**, open https://aman-portfolio-api.onrender.com/api/health. You should see `"database": "connected"`.

If Render gave your service a different address (because the name was taken), copy it, put it in `client/vercel.json` in place of `https://aman-portfolio-api.onrender.com`, then commit and push.

### 4. Deploy the website on Vercel

1. Sign up at https://vercel.com with your GitHub account.
2. Click **Add New** > **Project** and **Import** the Portfolio repository.
3. Set **Root Directory** to `client` (click *Edit* next to it). Vercel then detects **Vite** by itself.
4. Click **Deploy**. After a minute you get an address like `https://portfolio-xyz.vercel.app`.
5. Want a nicer address? In the project's *Settings* > *Domains*, add something like `aman-pokhariya.vercel.app` if it's free, then **redeploy** so the link-preview tags use it.

### 5. Test the live site

- [ ] The home page loads, and every section is there.
- [ ] `https://<your-site>/api/health` shows `"status": "ok"`. That request went through Vercel to Render.
- [ ] Log in at `https://<your-site>/admin` **on your phone**, ideally an iPhone with Safari, since it's the strictest browser about cookies.
- [ ] Upload something in the dashboard and send yourself a message through the contact form.

### 6. Check visitor IPs for the rate limiter

Open `https://<your-site>/api/health` and compare `yourIp` with your real IP. Search the web for "what is my IP" to find it.

- **Same address:** nothing to do.
- **Different address:** the API is seeing Vercel's address instead of yours. In Render, open the service > *Environment*, change `TRUST_PROXY` to `2`, and save. Render redeploys by itself. Check again.

### 7. Check your link preview

Paste your site's address into https://www.linkedin.com/post-inspector/. You should see your name, headline and the sunset preview image. WhatsApp and X use the same tags.

### 8. Optional tidy-up

- When you're happy with the new site, turn off GitHub Pages (repository *Settings* > *Pages*) and delete the `docs/` folder. Your two old demos already live in `client/public/demos/`.
- The **GitHub Student Developer Pack** includes free domain offers. Add a domain in Vercel under *Settings* > *Domains*, then add an environment variable `SITE_URL=https://your-domain` in Vercel and redeploy.

---

## The files in this part

| File | What it does |
|---|---|
| `render.yaml` | Tells Render how to build, start and configure the API |
| `client/vercel.json` | Forwards `/api` to Render, handles page refreshes, caches built files |
| `client/vite.config.js` | Fills in your site address, splits the build into cacheable files |
| `client/index.html` | Title, description and link-preview tags |
| `client/public/og-image.jpg` | The 1200×630 preview image (65 KB) |
| `client/public/favicon.svg` | The sunset icon on the browser tab |
| `client/public/robots.txt` | Asks search engines to skip `/admin` |

---

## How it works

### Where everything lives

```
Visitor's browser
      │   https://your-site.vercel.app
      ▼
 Vercel (website + CDN) ─── /api/* is forwarded ───▶ Render (Express API)
      │                                                    │
      │ serves index.html, JS, CSS, images                 ▼
      │ from servers all over the world             MongoDB Atlas (data)
      │                                             Cloudinary (files)
      ▼                                             Resend (emails)
```

### The production build

`npm run build` (Vercel runs it for you) turns the React code into small, optimised files in `client/dist/`:

```
dist/index.html
dist/assets/react-xxxx.js      React itself
dist/assets/router-xxxx.js     React Router
dist/assets/data-xxxx.js       TanStack Query and Axios
dist/assets/icons-xxxx.js      the icons you use
dist/assets/index-xxxx.js      your own public-site code
dist/assets/Markdown-xxxx.js   loaded later, in the background
dist/assets/Dashboard-xxxx.js  only downloaded when someone opens /admin
...
```

The `xxxx` part is a fingerprint of each file's contents. When a file changes, its name changes. So `vercel.json` can tell browsers to keep `/assets/` files for a year (`immutable`), and they never get a stale copy. Libraries like React go in their own files (`codeSplitting` in `vite.config.js`), so when you change your own code, returning visitors re-download only `index-xxxx.js`.

### vercel.json: two rewrites

```json
"rewrites": [
  { "source": "/api/:path*", "destination": "https://aman-portfolio-api.onrender.com/api/:path*" },
  { "source": "/(.*)", "destination": "/index.html" }
]
```

**Rule 1: forward the API.** The browser asks `your-site.vercel.app/api/...`, and Vercel fetches the answer from Render behind the scenes. It's the same job Vite's proxy does on your laptop (Part 1). Why does it matter?

- **Login works everywhere.** If the browser talked to `onrender.com` directly, the login cookie would belong to a different website. Browsers increasingly block those "third-party" cookies, and Safari blocks them completely, so logging in on an iPhone would silently fail. Through the rewrite, the cookie belongs to your own site.
- **No CORS.** Same website, so no cross-origin rules to configure.

**Rule 2: the SPA fallback.** If someone opens or refreshes `/admin/projects`, there's no such file on Vercel. This rule serves `index.html` instead, and React Router shows the right page. Vercel checks for real files first, so `/og-image.jpg` and `/demos/moon.html` still work. The API rule must come first, because Vercel tries rules in order.

### Hiding Render's sleep with the CDN

On the free plan, Render puts the API to sleep after **15 minutes** without requests, and waking it takes **about a minute**. Without help, the first visitor after a quiet hour would stare at a loading screen.

Remember the headers from Part 3?

```
CDN-Cache-Control: public, max-age=60, stale-while-revalidate=86400
```

Vercel's CDN reads them for responses it forwards from Render:

- `max-age=60`: keep a copy of the portfolio data for 60 seconds and answer from it directly.
- `stale-while-revalidate=86400`: after those 60 seconds, for up to a day, it may still answer **instantly from the old copy** while it fetches a fresh one from Render in the background.

So when a recruiter opens your site after Render fell asleep, Vercel answers immediately with the copy it has, and wakes Render behind the scenes. The page loads fast, and the next visitor gets fresh data.

Admin requests send `Cache-Control: no-store`, so private data is never cached. After you edit something, your own browser adds `?fresh=...` for 10 minutes and skips the CDN copy (Part 8), so you see changes immediately. Visitors see them within about a minute.

If the CDN has no copy at all, for example right after a new deploy, the first visitor still waits. That's why the loading screen explains *"The server is waking up"* (Part 4). Before a demo or interview, open the site a minute early.

### render.yaml, line by line

```yaml
services:
  - type: web                    # a web service that answers HTTP requests
    name: aman-portfolio-api     # becomes https://aman-portfolio-api.onrender.com
    runtime: node
    plan: free
    region: singapore            # the closest Render region to India
    rootDir: server              # deploy only the server folder
    buildCommand: npm ci         # install exactly what package-lock.json lists
    startCommand: npm start      # node src/server.js
    healthCheckPath: /api/health # Render checks this to know the API is alive
    autoDeployTrigger: commit    # redeploy on every push
    envVars:
      - key: NODE_ENV
        value: production
      - key: JWT_SECRET
        generateValue: true      # Render invents a random secret
      - key: MONGODB_URI
        sync: false              # Render asks you for it once
      # ...
```

Keeping this in a file is called **infrastructure as code**. Your hosting setup is saved, reviewed and versioned like the rest of the project.

### What `NODE_ENV=production` changes

| Behaviour | On your laptop | In production |
|---|---|---|
| Cookie `secure` flag | off (http://localhost) | on: HTTPS only |
| Error details for unexpected errors | shown | hidden from visitors, logged on Render |
| Missing `MONGODB_URI` or `JWT_SECRET` | warning, keeps running | refuses to start |
| Request log (morgan) | on | off |
| Contact form without Resend keys | prints the message in the terminal | answers "not available right now" |
| `trust proxy` | 0 | 1, or your `TRUST_PROXY` value |

### Trust proxy

Online, requests pass through proxies (Vercel, then Render's load balancer) before reaching Express. Each proxy records the address it received the request from in a header called `X-Forwarded-For`. `trust proxy` tells Express how many of those proxies to believe, so `req.ip` is the visitor's real address. The rate limiters from Part 6 count per IP, so if every visitor looked like Vercel's address, they'd all share one limit. The health route shows `yourIp` so you can check (step 6 above).

### Link previews

Apps like LinkedIn and WhatsApp don't run JavaScript when they build a preview. They read the plain `<meta>` tags in `index.html`:

```html
<meta property="og:title" content="Aman Pokhariya | Full Stack Developer" />
<meta property="og:image" content="__SITE_URL__/og-image.jpg" />
```

Preview images need a full address, but you don't know your address until Vercel gives you one. So `vite.config.js` replaces `__SITE_URL__` during the build with Vercel's `VERCEL_PROJECT_PRODUCTION_URL`, or with your own `SITE_URL` if you set one. The preview image is a 65 KB JPEG, because WhatsApp tends to skip large images.

### What the free plans give you

| Service | Free limit that matters |
|---|---|
| Render | Sleeps after 15 idle minutes, wakes in about a minute, no permanent disk, no outgoing SMTP |
| Vercel (Hobby) | Free for personal, non-commercial projects |
| MongoDB Atlas (M0) | 512 MB of storage, far more than a portfolio needs |
| Cloudinary | A monthly allowance of storage and transformations, plenty for a portfolio |
| Resend | 100 emails a day, 3,000 a month |

### The security checklist, all together

- [x] No sign-up route. The single admin is created by a script (Part 6)
- [x] Password hashed with bcrypt, cost 12, and the hash is hidden from queries (Parts 2 and 6)
- [x] JWT in an httpOnly, Secure, SameSite=Strict cookie (Part 6)
- [x] The whole `/api/admin` path locked by one middleware (Part 6)
- [x] Login limited to 5 failed attempts per 15 minutes (Part 6)
- [x] Every input validated by Zod, unknown fields removed, only safe links accepted (Part 8)
- [x] Markdown rendered without raw HTML (Part 5)
- [x] Uploads limited to images and PDFs under 5 MB (Part 9)
- [x] Helmet security headers, and private answers never cached (Part 6)
- [x] Secrets only in `.env` and the Render dashboard, never in Git (Part 1)
- [x] No visitor data stored anywhere (Part 9)

---

## If something goes wrong

| Problem | Fix |
|---|---|
| Render build fails at `npm ci` | `server/package-lock.json` must be committed. Run `git add server/package-lock.json`, commit and push. |
| Render log: `These settings are required in production: MONGODB_URI` | Add the variable in Render > your service > *Environment*. |
| Render log: `Could not connect to MongoDB` | Atlas *Network Access* needs `0.0.0.0/0` (step 2). Check the password in `MONGODB_URI` too. |
| Vercel shows **404** when you refresh a page like `/admin` | *Root Directory* must be `client`, so Vercel finds `client/vercel.json`. |
| `/api/...` on your Vercel site answers 404 or 502 | The Render address in `client/vercel.json` is wrong, or the API isn't live yet. |
| Login works on your laptop but not online | Log in through your Vercel address, not the `onrender.com` one. |
| Uploads or emails fail online but work locally | The Cloudinary or Resend variables are missing in Render. |
| An edit doesn't show for visitors straight away | Expected. The CDN copy refreshes within about a minute. |

## Questions you might be asked

**What is a CDN?** A content delivery network: servers around the world that keep copies of your files and answer visitors from the nearest one.

**Why does the frontend call `/api` on Vercel instead of Render directly?** The rewrite makes the API part of the same website. That keeps the login cookie first-party, so browsers like Safari don't block it, and it removes the need for CORS.

**What happens when the free Render server sleeps?** The first request wakes it up, which takes about a minute. The CDN's stale-while-revalidate copy hides that wait from most visitors.

**What is an SPA fallback?** A rule that serves `index.html` for unknown paths, so client-side routes like `/admin/projects` work when refreshed or opened directly.

**Why use environment variables instead of writing keys in the code?** Secrets stay out of Git, and the same code runs with different settings on your laptop and in production.

**What is infrastructure as code?** Describing your hosting setup in a file, like `render.yaml`, so it's versioned and repeatable instead of clicked together by hand.

---

## What's next?

Your portfolio is live. Parts 11 to 25 build the "crazy" features on top of it, without changing anything you've learned so far:

- **[Part 11](part-11-themes-hero-bento.md):** day and night themes, a sunset that sets as you scroll, and a bento grid.
- **[Part 12](part-12-projects-analytics.md):** project filters, drag-and-drop order and private, anonymous analytics.
- **[Part 13](part-13-blog.md):** a blog you write from the dashboard.
- **[Part 14](part-14-palette-terminal.md):** a Ctrl+K command palette, a terminal and a hidden moon.
- **[Part 15](part-15-github.md):** live GitHub stats.
- **[Part 16](part-16-ai-chat.md):** an AI chat that answers questions about your work.
- **[Part 17](part-17-live-visitors.md):** a live visitor counter with WebSockets.
- **[Part 18](part-18-two-factor.md):** two-factor login.
- **[Part 19](part-19-3d-orbit.md):** your projects as planets in 3D.
- **[Part 20](part-20-amanos-deploy.md):** AmanOS, a desktop version of the site, and putting it all online.
- **[Part 21](part-21-motion-system.md):** a Crazy or Calm switch for every visitor, and smooth scrolling.
- **[Part 22](part-22-pointer-text-effects.md):** a custom cursor, magnetic buttons, 3D tilt cards and living text.
- **[Part 23](part-23-scroll-storytelling.md):** scroll storytelling, and how to keep it smooth.
- **[Part 24](part-24-page-transitions-intro.md):** page transitions where pictures fly between pages, and an intro.
- **[Part 25](part-25-canvas-sound-fun.md):** an aurora, sound made in code, confetti, Matrix rain and constellations.
