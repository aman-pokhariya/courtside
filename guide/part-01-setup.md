# Part 1: Tools, folders and the first run

**At the end of this part** the website and the API run on your laptop. There's no database yet, so the page shows a friendly "database not connected" message. That's expected.

---

## Things you do by hand

Node.js 24 and Git are already installed on your laptop, so you can skip installing them.

1. **Open the project in VS Code.** Use File > Open Folder and pick `C:\Aman Data\MY Projects\Personal\courtside`.

2. **Install these VS Code extensions.** They're optional but make life easier:
   - *Tailwind CSS IntelliSense* suggests class names as you type.
   - *Thunder Client* lets you send requests to the API without writing code.
   - *MongoDB for VS Code* lets you browse your database (useful from Part 2).
   - *Prettier* formats your code when you save.

3. **Check you're on the rebuild branch.** Open the terminal with Ctrl + \` and run:

   ```bash
   git branch
   ```

   You should see `* mern-rebuild`. Your old site stays on the `main` branch, and GitHub Pages keeps serving it until the new one is ready.

4. **Install everything:**

   ```bash
   npm run setup
   ```

   This installs the packages for all three `package.json` files and creates `server/.env`. It's safe to run again, because it never overwrites an existing `.env`.

5. **Start both servers:**

   ```bash
   npm run dev
   ```

6. **Open http://localhost:5173.** You'll see "Couldn't load the portfolio" with the message *The database is not connected*. Part 2 fixes that.

7. **Open http://localhost:5173/api/health.** You'll see something like:

   ```json
   { "status": "ok", "database": "not connected", "uptimeSeconds": 12, "yourIp": "::1" }
   ```

8. **Stop the servers** with Ctrl + C in the terminal.

---

## The big picture

```
 Your browser  http://localhost:5173
      │
      │  pages, CSS and JavaScript ......... served by Vite from client/
      │  every request that starts /api ..... forwarded by Vite to port 5000
      ▼
 Express API   http://localhost:5000 ........ server/
      │
      ▼
 MongoDB Atlas (added in Part 2)
```

**MERN** is four tools that all use JavaScript:

| Letter | Tool | Its job in this project |
|---|---|---|
| M | MongoDB | Stores your profile, projects, skills and so on |
| E | Express | Answers requests like "give me the portfolio" or "save this project" |
| R | React | Builds the pages people see and click |
| N | Node.js | Runs JavaScript outside the browser, so Express can run on a server |

---

## The folders

```
Portfolio/
├── package.json        scripts that run things in both halves
├── render.yaml         how Render deploys the API (Part 10)
├── guide/              this guide
├── docs/               your old static site (GitHub Pages still uses it)
├── server/             the Express API
│   ├── .env            your secrets (never committed)
│   ├── .env.example    the list of settings, without values
│   ├── src/
│   │   ├── config/        settings, database and Cloudinary connections
│   │   ├── models/        Mongoose models: the shape of each kind of data
│   │   ├── validators/    Zod rules that check incoming data
│   │   ├── middleware/    functions that run before routes (login lock, rate limits...)
│   │   ├── controllers/   the code that does the work for each route
│   │   ├── routes/        which URL runs which controller
│   │   ├── utils/         small helpers
│   │   ├── scripts/       setup, seed and create-admin commands
│   │   ├── app.js         builds the Express app
│   │   └── server.js      connects to MongoDB and starts listening
│   └── tests/          automated tests
└── client/             the React website and dashboard
    ├── index.html      the one HTML page React draws into
    ├── vite.config.js  Vite settings, including the dev proxy
    ├── vercel.json     how Vercel serves the site (Part 10)
    ├── public/         files served as they are: images, favicon, your old demos
    └── src/
        ├── main.jsx       the starting point
        ├── App.jsx        the list of pages and their URLs
        ├── index.css      Tailwind and the theme colours
        ├── api/           functions that call the API
        ├── hooks/         reusable React logic
        ├── lib/           small helpers
        ├── components/    pieces used on many pages
        ├── layouts/       the frame around public pages and dashboard pages
        └── pages/         public/ for visitors, admin/ for the dashboard
```

---

## The files in this part

| File | What it does |
|---|---|
| `package.json` (root) | Scripts that run commands inside `server/` and `client/` |
| `server/package.json`, `client/package.json` | Each half's packages and scripts |
| `.gitignore` | Files Git must never commit, like `node_modules` and `.env` |
| `server/.env.example` | Every setting the server understands, with notes |
| `server/src/scripts/setupEnv.js` | Creates `server/.env` with a random secret |
| `client/vite.config.js` | Vite settings, including the dev proxy |
| `server/src/server.js` and `server/src/app.js` | Start the API (explained in Parts 2 and 3) |
| `server/src/routes/health.routes.js` | The `/api/health` check |

---

## How it works

### npm and package.json

`package.json` describes a JavaScript project:

- **dependencies** are packages the code needs to run, like `express`.
- **devDependencies** are only needed while developing, like `vite` or test tools.
- **scripts** are shortcuts. `npm run dev` runs whatever the `dev` script says.

`npm install` downloads packages into `node_modules/`. That folder is huge and can always be rebuilt, so it's never committed. `package-lock.json` records the exact version of every package, so your laptop, Render and Vercel all install the same thing. Always commit the lock file.

### Why three package.json files?

The client and server are deployed to different places (Vercel and Render) and need different packages. Each has its own `package.json`. The root one only holds `concurrently` and handy scripts:

| Root script | What it runs |
|---|---|
| `setup` | `npm install` in all three places, then `setupEnv.js` |
| `dev` | The server's `dev` and the client's `dev` at the same time |
| `seed`, `seed:reset`, `create-admin`, `test` | The server scripts with the same names |
| `build` | The client's production build |

`npm run dev --prefix server` means "run the `dev` script inside the `server` folder".

### concurrently

It runs two commands in one terminal and labels each line, so you see `[server] ...` and `[client] ...` side by side. If one crashes, `--kill-others-on-fail` stops the other.

### ES modules

`server/package.json` has `"type": "module"`, so the server uses modern `import` and `export` instead of `require()`. One rule to remember: relative imports must end in `.js`, like `import { config } from './config/env.js'`.

### node --watch

The server's `dev` script is `node --watch src/server.js`. Node restarts the server every time you save a server file. It does **not** watch `.env`, so restart `npm run dev` yourself after editing `.env`.

### Vite

Vite serves the React app during development and reloads the page instantly when you save. For production it builds small, optimised files (Part 10).

### The dev proxy

This is in `client/vite.config.js`:

```js
server: {
  port: 5173,
  proxy: { '/api': 'http://localhost:5000' },
},
```

Your browser only ever talks to `localhost:5173`. When React asks for `/api/public/portfolio`, Vite quietly forwards it to Express on port 5000. To the browser, the website and the API look like **one website**. That matters for two reasons:

- **Cookies just work.** The login cookie (Part 6) belongs to the same site as the pages.
- **No CORS setup.** CORS is the browser rule that blocks requests between different websites. Same site means no CORS errors.

In production, Vercel does exactly the same job with a "rewrite" (Part 10), so the code never changes between your laptop and the live site.

### .env, secrets and .gitignore

Some settings change between your laptop and the live server, like the database address. Some are secrets, like API keys. Both live in `server/.env`:

```
MONGODB_URI=mongodb+srv://...
JWT_SECRET=a58d84...
```

`.gitignore` lists `.env`, so Git never uploads your secrets to GitHub. `.env.example` is committed instead, so anyone can see which settings exist without seeing your values.

`setupEnv.js` copies `.env.example` to `.env` and fills in `JWT_SECRET` with 96 random characters from Node's `crypto` module. You'll learn what that secret does in Part 6.

### The health route

`server/src/routes/health.routes.js` answers `GET /api/health` with the API's status. Render uses it in Part 10 to check the API is alive, and you use it to see whether the database is connected.

---

## Check that it works

- [ ] `npm run dev` prints `[server] API running at http://localhost:5000` and `[client] VITE ... ready`.
- [ ] http://localhost:5173/api/health shows `"status": "ok"`.
- [ ] `git status` does **not** list `server/.env`.

## If something goes wrong

| Problem | Fix |
|---|---|
| `EADDRINUSE: address already in use :::5000` | Another copy of the server is running. Close other terminals, or change `PORT` in `server/.env` and the proxy port in `vite.config.js`. |
| `'vite' is not recognized` | Packages aren't installed. Run `npm run setup` again. |
| `[vite] http proxy error ... ECONNREFUSED` right after starting | Vite started a moment before Express. It's harmless if it doesn't repeat. |

## Questions you might be asked

**What does MERN stand for?** MongoDB, Express, React and Node.js. MongoDB stores data, Express handles API requests, React builds the interface and Node.js runs JavaScript on the server.

**Why separate client and server folders?** They're two programs deployed to different hosts. The client is static files on Vercel's CDN. The server is a running Node.js process on Render.

**What is package-lock.json for?** It pins the exact version of every package, so every install gives the same result.

**Why isn't .env committed?** It holds secrets. Anyone who can read the repository could use them.

**What does the Vite proxy do?** It forwards `/api` requests from the React dev server to Express, so both look like one website. That avoids CORS problems and lets the login cookie work.
