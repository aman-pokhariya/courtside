# Part 3: Starter content and the public API

**At the end of this part** your database holds your profile, three projects and fourteen skills, and the API serves them to anyone who asks.

---

## Things you do by hand

1. With the servers stopped or running, run:

   ```bash
   npm run seed
   ```

   You should see `Seeded 1 profile, 3 projects and 14 skills.`

2. Open http://localhost:5173/api/public/portfolio in your browser. You'll see all the content as JSON. Firefox and Edge format it nicely.

3. Open http://localhost:5173/api/public/projects/moon-animation to see one project, including its long description.

4. Reload http://localhost:5173. Your portfolio appears.

5. Try the same requests in **Thunder Client**: *New Request* > `GET` > `http://localhost:5000/api/public/portfolio` > *Send*.

To start over at any point, run `npm run seed:reset`. It deletes all content and seeds again, but never touches your admin account.

---

## Where the starter content came from

`server/src/scripts/seedContent.js` takes everything from your old `docs/index.html`:

- **Profile:** your name, a headline, your bio, your public email and your LinkedIn, Instagram and GitHub links. The bio is lightly updated, because the old one mentioned a March 2026 goal that has passed. Your phone number is left out on purpose, because anyone with the link can see this site.
- **Projects:** the Moon Animation and the Coffee Shop Menu, plus this MERN portfolio itself. The two old demos were copied to `client/public/demos/`, so their "Live" links still work.
- **Skills:** Java, C++, Python, JavaScript, HTML, CSS, React, Tailwind CSS, Node.js, Express, MongoDB, Git, GitHub and VS Code.

After seeding, edit everything from the dashboard (Part 8) instead of this file.

The script is safe to run twice: if a profile already exists, it changes nothing and tells you about `seed:reset`.

---

## The files in this part

| File | What it does |
|---|---|
| `server/src/scripts/seedContent.js` | Loads the starter content |
| `server/src/app.js` | Builds the Express app: middleware, routes, error handling |
| `server/src/routes/public.routes.js` | The URLs anyone can call |
| `server/src/controllers/public.controller.js` | The code behind those URLs |
| `server/src/utils/httpError.js` | A tidy way to send errors like "Project not found" |
| `server/src/middleware/errorHandler.js` | Turns every error into a clean JSON answer |

---

## How it works

### REST in two minutes

The API follows **REST**: each URL is a *resource*, and the HTTP *method* says what to do with it.

| Method | Meaning | Example in this project |
|---|---|---|
| `GET` | Read | `GET /api/public/portfolio` |
| `POST` | Create | `POST /api/admin/projects` |
| `PUT` | Replace or update | `PUT /api/admin/projects/:id` |
| `DELETE` | Delete | `DELETE /api/admin/projects/:id` |

The **status code** says how it went:

| Code | Meaning | When you'll see it here |
|---|---|---|
| 200 | OK | Most successful requests |
| 201 | Created | A new project, skill or upload |
| 204 | No Content | A successful delete |
| 400 | Bad Request | Invalid form data |
| 401 | Unauthorized | Not logged in |
| 404 | Not Found | Unknown project or URL |
| 409 | Conflict | A duplicate, like two projects with the same slug |
| 413 | Too Large | An upload bigger than 5 MB |
| 429 | Too Many Requests | Rate limit hit (Part 6) |
| 500 | Server Error | A bug |
| 503 | Unavailable | Database not connected, or a service not set up |

### The journey of one request

When the browser asks for `GET /api/public/portfolio`, it flows through `app.js` from top to bottom:

```js
app.use(helmet());                       // 1. add safe HTTP headers
app.use(morgan('dev'));                  // 2. log the request in your terminal
app.use(express.json({ limit: '1mb' })); // 3. read JSON bodies into req.body
app.use(cookieParser());                 // 4. read cookies into req.cookies

app.use('/api/health', healthRoutes);
app.use('/api', apiLimiter, requireDb);  // 5. rate limit, and check the database
app.use('/api/public', publicRoutes);    // 6. the matching route runs its controller
app.use('/api/auth', authRoutes);
app.use('/api/admin', requireAdmin, adminRoutes);

app.use(notFound);                       // 7. no route matched: 404
app.use(errorHandler);                   // 8. anything threw an error: clean JSON
```

Each `app.use` is **middleware**: a function that receives the request, does something, and either answers or calls `next()` to pass it on.

### Routes and controllers

Routes only connect URLs to functions. `public.routes.js`:

```js
router.get('/portfolio', getPortfolio);
router.get('/projects/:slug', getProjectBySlug);
router.post('/contact', contactLimiter, validate(contactSchema), sendContactMessage); // Part 9
```

Controllers do the work. Keeping them apart makes each file short and easy to test.

### One request for the whole home page

The home page needs six kinds of data. Instead of six requests from the browser, `getPortfolio` runs six database queries **at the same time** with `Promise.all`:

```js
const [profile, projects, skills, experiences, educations, certificates] = await Promise.all([
  Profile.findOne().lean(),
  Project.find({ published: true }).sort(PROJECT_SORT).select('-description').lean(),
  Skill.find().sort(SKILL_SORT).lean(),
  Experience.find().sort(EXPERIENCE_SORT).lean(),
  Education.find().sort(EDUCATION_SORT).lean(),
  Certificate.find().sort(CERTIFICATE_SORT).lean(),
]);
```

- `{ published: true }` hides projects you've switched off.
- `.select('-description')` leaves out the long write-ups, since the cards don't need them. The detail page fetches its own project.
- `.lean()` returns plain JavaScript objects instead of full Mongoose documents. They're faster and we only need to read them.

### Errors without try/catch

When a project doesn't exist, the controller simply throws:

```js
if (!project) throw new HttpError(404, 'Project not found');
```

**Express 5** catches errors from `async` functions and passes them to the error handler. Older Express needed a `try/catch` in every controller.

`errorHandler.js` then turns each kind of error into a clean answer: an `HttpError` keeps its status, a Mongoose validation error becomes 400, a bad id becomes 400, a duplicate becomes 409. Anything unexpected becomes 500, and in production the real error message is hidden from visitors and only logged on the server.

### Caching headers, for later

`getPortfolio` also sets two headers:

```
Cache-Control: no-cache
CDN-Cache-Control: public, max-age=60, stale-while-revalidate=86400
```

They don't matter on your laptop. In Part 10 they let Vercel's CDN keep a copy of your public data, so visitors don't wait for Render's free server to wake up. You'll see exactly how there.

---

## Check that it works

- [ ] `npm run seed` reports the content, and a second run says "already has content".
- [ ] http://localhost:5173/api/public/portfolio shows your profile, 3 projects and 14 skills.
- [ ] http://localhost:5173/api/public/projects/nope answers `{"message":"Project not found"}`.
- [ ] http://localhost:5173/api/public/nothing answers `{"message":"Route not found: GET /api/public/nothing"}`.
- [ ] Your terminal shows a line for each request, like `GET /api/public/portfolio 200 12.3 ms`.

## If something goes wrong

| Problem | Fix |
|---|---|
| `Add MONGODB_URI to server/.env first` | Finish Part 2. |
| `Your database already has content` | That's the safety check. Use `npm run seed:reset` to start over. |
| `E11000 duplicate key` | You tried to insert something that already exists. Run `npm run seed:reset`. |

## Questions you might be asked

**What is REST?** A way to design APIs where URLs name resources and HTTP methods (GET, POST, PUT, DELETE) say what to do with them.

**What is middleware?** A function that runs during a request before the final handler. It can change the request, answer early, or pass it on with `next()`. Examples here: Helmet, the JSON reader, the rate limiter and the login lock.

**What's the difference between a route and a controller?** A route maps a URL and method to a function. The controller is that function: it reads the request, talks to the database and sends the answer.

**Why Promise.all?** It runs independent queries in parallel, so the total time is about as long as the slowest query instead of all of them added together.

**What does .lean() do?** It returns plain objects instead of Mongoose documents, which is faster when you only need to read data.

**What's the difference between a 404 and a 500?** 404 means what you asked for doesn't exist. 500 means the server failed while handling a valid request.
