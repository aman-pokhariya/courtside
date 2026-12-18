# Courtside

**A portfolio you can play.** Walk a 3D basketball court, pick a project from the ball rack and sink a shot to open it. Visitors who'd rather read can switch to a classic scrolling view.

Courtside started as my portfolio and is now a project of its own. My current portfolio is at [aman-pokhariya.github.io](https://aman-pokhariya.github.io).

It's a full-stack app with two sides:

- **A public website** that anyone with the link can view. Nobody signs up, and nothing about visitors is stored.
- **A private dashboard** where only the owner logs in to add, edit and delete everything on the site.

Built with **MongoDB, Express, React and Node.js**, and explained step by step in the [25-part build guide](guide/README.md).

## Features

| Area | What you get |
|---|---|
| Public site | A sunset hero that sets as you scroll (parallax), day and night themes, a bento-grid About, skills, projects with technology filters and a 3D orbit view, live GitHub stats, a blog, an experience and education timeline, certificates, a contact form |
| Motion and effects | A Crazy/Calm switch for every visitor (and automatic calm for "reduce motion"), smooth scrolling, a custom cursor, magnetic buttons, 3D tilt cards, scroll storytelling (a pinned sideways gallery, a scroll-lit statement, a velocity marquee, a progress bar), page transitions where covers and titles fly between pages, an intro, sound design made in code, confetti, Matrix rain and a constellation |
| Extras | An AI chat that answers questions about the portfolio (Claude API), a live visitor counter (WebSockets), a Ctrl+K command palette, a terminal with commands, a hidden easter egg, and AmanOS: the whole site as a desktop with windows |
| Dashboard | Login with optional two-factor codes, an overview with anonymous visitor charts and a setup checklist, profile editor, create/edit/delete for projects, skills, experience, education, certificates and blog posts, drag-and-drop order, image and PDF uploads, Markdown editor with preview |
| Security | No sign-up route, bcrypt-hashed password, TOTP two-factor login with hashed recovery codes, JWT in an httpOnly SameSite=Strict cookie, rate limits, Zod validation on every request, Helmet headers, only safe links allowed |
| Privacy | No visitor accounts, cookies or tracking. Visits and views are anonymous counters. Contact messages are emailed and AI chats are never stored |
| Speed | Vercel's CDN keeps a copy of public data so visitors don't wait for a sleeping server, code splitting (three.js, Lenis and the dashboard load only when needed), WebP images, automatic Cloudinary image optimisation, scroll effects that share one animation frame, and animations that pause off screen |
| Quality | 43 automated API tests, including two-factor login, the AI chat (with a fake Claude) and live WebSocket counts |

## Tech stack

| Part | Tools |
|---|---|
| Frontend | React 19, Vite, React Router, TanStack Query, Axios, React Hook Form, Tailwind CSS 4, react-markdown, three.js with React Three Fiber, dnd-kit, Lenis (smooth scrolling) |
| Browser APIs | View Transitions, scroll-driven animations, Web Audio, Web Animations, Canvas 2D, IntersectionObserver |
| Backend | Node.js, Express 5, Mongoose, Zod, jsonwebtoken, bcryptjs, Helmet, express-rate-limit, Multer, ws (WebSockets), otpauth and qrcode (two-factor login), Anthropic SDK |
| Services | MongoDB Atlas (database), Cloudinary (files), Resend (email), Anthropic (AI chat), GitHub API (stats) |
| Hosting | Vercel (website), Render (API) |

## Quick start

You need Node.js 22.22 or newer.

```bash
npm run setup          # installs everything and creates server/.env
# put your MongoDB connection string in server/.env   (guide Part 2)
npm run seed           # loads starter content
# put ADMIN_EMAIL and ADMIN_PASSWORD in server/.env   (guide Part 6)
npm run create-admin   # creates your login, then delete ADMIN_PASSWORD from .env
npm run dev            # website: http://localhost:5173   dashboard: http://localhost:5173/admin
```

## Scripts

Run these from the project root.

| Command | What it does |
|---|---|
| `npm run setup` | Installs packages for the root, server and client, and creates `server/.env` |
| `npm run dev` | Starts the API (port 5000) and the website (port 5173) together |
| `npm run seed` | Adds starter content to an empty database or appends missing catalog projects to an existing portfolio while preserving its records |
| `npm run seed:reset` | Deletes all content (not your admin account) and seeds again |
| `npm run create-admin` | Creates your admin account, or resets its password |
| `npm run disable-2fa` | Turns off two-factor login if you lose your phone and recovery codes |
| `npm test` | Runs the API tests against a temporary in-memory database |
| `npm run build` | Builds the website for production into `client/dist` |

## Folders

```
Portfolio/
├── client/          React website and dashboard (deployed to Vercel)
├── server/          Express API (deployed to Render)
├── guide/           The 25-part build guide
├── docs/            The old static site, still served by GitHub Pages
└── render.yaml      Tells Render how to deploy the API
```

## Deploying

Everything runs on free plans, except the optional AI chat, which uses a little prepaid Anthropic credit. [Part 10 of the guide](guide/part-10-deploy.md) walks through MongoDB Atlas, Render and Vercel step by step, and [Part 20](guide/part-20-amanos-deploy.md) adds the settings for the newer features.
