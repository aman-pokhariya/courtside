# The build guide

This folder explains the whole portfolio in 25 parts: Parts 1 to 10 go from an empty folder to a live website, Parts 11 to 20 add the "crazy" features, like the sunset hero, the AI chat and AmanOS, and Parts 21 to 25 add the motion and effects: smooth scrolling, a custom cursor, scroll storytelling, page transitions and sound.

All the code is already written and tested, so the site runs as soon as you finish the manual steps. Read one part at a time. Each part tells you:

- **what you'll have at the end**,
- **the things only you can do by hand**, like creating accounts and pasting keys,
- **which files belong to that part**, and how they work,
- **how to check it works**, and what to do if it doesn't,
- **questions a teacher might ask** about it, with short answers for your viva.

## The 25 parts

| Part | Topic | What you do by hand |
|---|---|---|
| [1](part-01-setup.md) | Tools, folders and the first run | Run two commands |
| [2](part-02-database.md) | MongoDB Atlas and the Mongoose models | Create a free database and paste its address |
| [3](part-03-public-api.md) | Starter content and the public API | Run the seed command |
| [4](part-04-react-foundations.md) | React foundations: routing and data loading | Nothing, just explore |
| [5](part-05-public-sections.md) | The public website sections | Nothing, just explore |
| [6](part-06-auth-server.md) | Admin login on the server | Choose your password and create your account |
| [7](part-07-dashboard-shell.md) | The dashboard shell | Log in for the first time |
| [8](part-08-crud.md) | Managing content (CRUD) | Add your real education, experience and certificates |
| [9](part-09-uploads-contact.md) | Uploads and the contact form | Create Cloudinary and Resend accounts |
| [10](part-10-deploy.md) | Polish and deploy | Put the site online with Render and Vercel |
| [11](part-11-themes-hero-bento.md) | Day and night themes, the sunset hero, the bento grid | Nothing, just scroll |
| [12](part-12-projects-analytics.md) | Project filters, drag-and-drop order, private analytics | Drag your projects into order |
| [13](part-13-blog.md) | The blog | Review and publish the starter post |
| [14](part-14-palette-terminal.md) | Command palette, terminal and the secret moon | Nothing, just try them |
| [15](part-15-github.md) | Live GitHub stats | Optional: create a read-only GitHub token |
| [16](part-16-ai-chat.md) | The AI chat | Create an Anthropic key and add a little credit |
| [17](part-17-live-visitors.md) | The live visitor counter | Online: set `ALLOWED_ORIGINS` |
| [18](part-18-two-factor.md) | Two-factor login | Scan a QR code, save your recovery codes |
| [19](part-19-3d-orbit.md) | Projects in 3D orbit | Nothing, just try it |
| [20](part-20-amanos-deploy.md) | AmanOS, and putting everything online | Add the new settings in Render and push |
| [21](part-21-motion-system.md) | Crazy or calm: the FX panel and smooth scrolling | Nothing, just try the ⚡ button |
| [22](part-22-pointer-text-effects.md) | Custom cursor, magnetic and 3D tilt, living text | Nothing, just move the mouse |
| [23](part-23-scroll-storytelling.md) | Scroll storytelling, and keeping it smooth | Nothing, just scroll |
| [24](part-24-page-transitions-intro.md) | Page transitions and the intro | Nothing, just open a project |
| [25](part-25-canvas-sound-fun.md) | Aurora, sound design, confetti, Matrix rain, constellations | Optional: turn the sound on |

## Every manual step in one checklist

- [ ] **Part 1:** run `npm run setup`, then `npm run dev`, and open http://localhost:5173
- [ ] **Part 2:** create a free MongoDB Atlas cluster, a database user and a Network Access rule
- [ ] **Part 2:** paste the connection string into `server/.env` as `MONGODB_URI`
- [ ] **Part 3:** run `npm run seed`
- [ ] **Part 6:** put `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `server/.env`, run `npm run create-admin`, then delete the `ADMIN_PASSWORD` line
- [ ] **Part 7:** log in at http://localhost:5173/admin
- [ ] **Part 8:** add your education, experience and certificates in the dashboard
- [ ] **Part 9:** create a Cloudinary account, paste its three keys, turn on PDF delivery, upload your photo and resume
- [ ] **Part 9:** create a Resend account, paste the API key and your email, send yourself a test message
- [ ] **Part 10:** push to GitHub, allow Render in Atlas, deploy the API on Render and the website on Vercel
- [ ] **Part 10:** test the live site on your phone, including logging in
- [ ] **Part 11:** optional: add your pronouns in Dashboard > Profile
- [ ] **Part 13:** review the starter blog post, then publish it
- [ ] **Part 15:** optional: create a read-only GitHub token and add `GITHUB_TOKEN` for the contribution graph
- [ ] **Part 16:** create an Anthropic API key, add a little prepaid credit with auto-reload off, add `ANTHROPIC_API_KEY`
- [ ] **Part 18:** turn on two-factor login and save your recovery codes somewhere safe
- [ ] **Part 20:** add the new settings in Render (and `ALLOWED_ORIGINS`), push, and test the live site
- [ ] **Part 21:** optional: decide whether new visitors start in Crazy or Calm (`DEFAULTS` in `fxStore.js`)
- [ ] **Parts 21 to 25:** try the site with Crazy and Calm, with a mouse and on your phone

## Words you'll see a lot

| Word | Meaning |
|---|---|
| **Client** or **frontend** | The React website that runs in the visitor's browser (`client/` folder) |
| **Server**, **backend** or **API** | The Express program that answers requests and talks to the database (`server/` folder) |
| **Endpoint** or **route** | One URL the API answers, like `GET /api/public/portfolio` |
| **Middleware** | A function that runs before the route handler, like the login check |
| **Environment variable** | A setting read from `server/.env` locally or from the hosting dashboard online |
| **Deploy** | Put the code on a server on the internet so others can use it |
