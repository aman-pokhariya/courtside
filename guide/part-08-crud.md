# Part 8: Managing content (CRUD)

**At the end of this part** you can create, edit and delete every kind of content from the dashboard, and you understand how both sides check the data.

---

## Things you do by hand

Fill your portfolio with real information:

1. **Education:** *Education* > *New education entry*. Add your degree (for example "B.Tech in Computer Science"), your college, your start year, your expected end year and your CGPA.
2. **Experience:** add internships, club roles, freelance work or volunteering, if you have any. Write one point per line, starting with a verb: *Built*, *Designed*, *Improved*.
3. **Certificates:** add courses you've finished (freeCodeCamp, NPTEL, Coursera, hackathons) with their credential links.
4. **Profile:** add your location, tick **Open to opportunities** if you want the green badge, and adjust your headline and the typing-animation lines.
5. **Skills:** add or remove skills and set their order.
6. **Try hiding a project:** edit it, untick **Show on the website**, save, and check it disappears from http://localhost:5173. Tick it again to bring it back.
7. **Try breaking the rules** to see validation: save a project with no title, or a live link like `javascript:alert(1)`. The message appears right under the field.

---

## The files in this part

**Server**

| File | What it does |
|---|---|
| `server/src/routes/admin.routes.js` | Every admin route, created in a loop |
| `server/src/validators/schemas.js` | Zod rules for every form |
| `server/src/middleware/validate.js` | Runs a Zod schema before the controller |
| `server/src/controllers/crudFactory.js` | Builds list, get, create, update and delete for any model |
| `server/src/controllers/resources.controller.js` | The five collections, built by the factory |
| `server/src/controllers/profile.controller.js` | Reads and saves the single profile |
| `server/src/utils/slugify.js`, `utils/links.js` | URL-friendly names and link safety checks |

**Client**

| File | What it does |
|---|---|
| `client/src/pages/admin/resources.js` | Describes each collection: its fields, labels and list columns |
| `client/src/pages/admin/profileFields.js` | The profile form, in sections |
| `client/src/pages/admin/ResourceList.jsx` | One list page for every collection |
| `client/src/pages/admin/ResourceForm.jsx` | One create/edit page for every collection |
| `client/src/pages/admin/ProfilePage.jsx` | The profile editor |
| `client/src/pages/admin/formValues.js` | Converts between form values and API data |
| `client/src/pages/admin/components/FormField.jsx` | Draws any field from its description |
| `client/src/pages/admin/components/MarkdownEditor.jsx` | Textarea with a live preview tab |

---

## How it works

### CRUD and HTTP

**CRUD** means Create, Read, Update, Delete, the four things you do with stored data. Each one is an HTTP method on a URL:

| Action | Request | Answer |
|---|---|---|
| List all projects | `GET /api/admin/projects` | 200 and an array |
| Read one | `GET /api/admin/projects/:id` | 200, or 404 |
| Create | `POST /api/admin/projects` | 201 and the new project |
| Update | `PUT /api/admin/projects/:id` | 200 and the updated project |
| Delete | `DELETE /api/admin/projects/:id` | 204 and no body |

The admin list includes hidden projects. The public API from Part 3 doesn't.

### Five collections, one loop

Every collection needs the same five routes, so `admin.routes.js` creates them in a loop:

```js
const collections = [
  ['projects', projectController, projectSchema],
  ['skills', skillController, skillSchema],
  ['experiences', experienceController, experienceSchema],
  ['educations', educationController, educationSchema],
  ['certificates', certificateController, certificateSchema],
];

for (const [name, controller, schema] of collections) {
  router.get(`/${name}`, controller.list);
  router.post(`/${name}`, validate(schema), controller.create);
  router.get(`/${name}/:id`, controller.getOne);
  router.put(`/${name}/:id`, validate(schema), controller.update);
  router.delete(`/${name}/:id`, controller.remove);
}
```

That's 25 routes in a few lines, and all of them are behind the `requireAdmin` lock from Part 6.

### Checking data with Zod

Never trust data from a browser. Someone could skip your form and send anything with Thunder Client. So every create and update passes through `validate(schema)` first:

```js
export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      return res.status(400).json({
        message: 'Please fix the highlighted fields',
        errors: result.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
      });
    }
    req.body = result.data;   // the cleaned version
    next();
  };
}
```

`schemas.js` builds each schema from small reusable pieces:

```js
export const projectSchema = z.object({
  title: requiredText('Title', 100),
  summary: requiredText('Summary', 300),
  techStack: textList('technology', 20, 40),
  coverImage: file,
  liveUrl: link('Live link'),
  featured: z.boolean().default(false),
  published: z.boolean().default(true),
  // ...
});
```

What Zod does for you:

- **Checks** types, required fields and lengths, with messages written for humans.
- **Cleans**: trims spaces, lower-cases emails, turns `"2024-05"` into a real date.
- **Fills defaults**, like `published: true`.
- **Removes unknown fields.** If someone sends `{ "title": "x", "isAdmin": true }`, the `isAdmin` part is dropped. A test checks this.
- **Checks rules across fields**, like an end date being after the start date:

  ```js
  .refine((data) => !data.endDate || data.endDate >= data.startDate, {
    error: 'End date must be after the start date',
    path: ['endDate'],
  });
  ```

**Safe links.** `link()` only accepts `https://...`, `http://...`, or a path on your own site like `/demos/moon.html`. A link such as `javascript:alert(1)` is a valid URL, but clicking it would run code, so it's refused.

Mongoose checks its own schema rules again when saving, as a second safety net.

### The CRUD factory

Five collections times five actions would be 25 nearly identical functions. Instead, `crudFactory.js` has one function that **builds** them for any model:

```js
export function createCrudController(Model, { label, sort, fileFields = [], prepare } = {}) {
  async function findOr404(id) {
    const doc = await Model.findById(id);
    if (!doc) throw new HttpError(404, `${label} not found`);
    return doc;
  }

  return {
    async list(req, res) { res.json(await Model.find().sort(sort).lean()); },
    async create(req, res) {
      const data = prepare ? await prepare(req.body, null) : req.body;
      res.status(201).json(await Model.create(data));
    },
    async update(req, res) {
      const doc = await findOr404(req.params.id);
      doc.set(prepare ? await prepare(req.body, doc) : req.body);
      await doc.save();                     // runs the schema rules again
      res.json(doc);
    },
    // getOne and remove follow the same pattern
  };
}
```

`resources.controller.js` then makes each controller in one line, like `createCrudController(Skill, { label: 'Skill', sort: SKILL_SORT })`.

This works because of a **closure**: the returned functions remember `Model`, `label` and the other options they were created with.

Projects use the `prepare` option to create the **slug**, the URL-friendly name in `/projects/moon-animation`. `slugify('My Cool Project!')` gives `my-cool-project`. If that's taken, it tries `my-cool-project-2`, then `-3`, and so on.

### The profile is a single document

There's only ever one profile, so it doesn't use the factory. `updateProfile` finds it, or creates it the first time:

```js
const profile = (await Profile.findOne()) ?? new Profile();
profile.set(req.body);
await profile.save();
```

### The client mirrors the factory: one config, two pages

The dashboard doesn't have a separate page for each collection. `resources.js` **describes** each one:

```js
skills: {
  label: 'Skills',
  singular: 'skill',
  primary: (item) => item.name,        // the main text in the list
  secondary: (item) => item.category,  // the grey text under it
  fields: [
    { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'React' },
    { name: 'category', label: 'Category', type: 'select', options: SKILL_CATEGORIES },
    { name: 'order', label: 'Order', type: 'number', default: 0 },
  ],
},
```

`ResourceList.jsx` and `ResourceForm.jsx` read this description for whichever collection is in the URL (`/admin/skills`, `/admin/projects/new`...). `FormField.jsx` draws the right input for each `type`: text box, number, month picker, textarea, Markdown editor, dropdown, checkbox, or image or PDF upload.

**To add a new field to a collection**, change three places: the Mongoose model, the Zod schema, and the `fields` list in `resources.js`. The form, the saving and the validation messages all follow automatically.

### React Hook Form

React Hook Form manages form values without a `useState` for every input:

```jsx
const { register, control, handleSubmit, reset, setError, formState: { errors } } = useForm({
  defaultValues: buildFormValues(fields, null),
});

<input {...register('title', { required: 'Title is required' })} />
```

- `register` connects a normal input.
- `Controller` connects custom inputs, like the image uploader and the Markdown editor.
- `reset(values)` fills the form when the saved item finishes loading.
- `handleSubmit` checks the simple browser-side rules, then calls your save function.

### Form values versus API values

Some fields look different in the form and in the database. `formValues.js` converts both ways:

| Field type | In the form | Sent to the API |
|---|---|---|
| `tags` (tech stack) | `"React, Node.js"` | `["React", "Node.js"]` |
| `list` (bullet points, roles) | one item per line | an array of strings |
| `month` | `"2024-05"` | `"2024-05"` (the server turns it into a date) |
| `number` | `"2027"` or empty | `2027` or `null` |
| `image`, `file` | `{ url, publicId }` or nothing | the same, or `null` |

### Showing server errors next to fields

When the API answers 400, `applyServerErrors` puts each message under its field:

```js
for (const { field, message } of getFieldErrors(error)) {
  setError(field, { type: 'server', message });
}
```

So the browser checks the easy things instantly, and the server, which has the final say, explains anything else in the same place.

### Saving, then refreshing what's on screen

```js
const save = useMutation({
  mutationFn: (payload) => (isNew ? adminApi.create(resource, payload) : adminApi.update(resource, id, payload)),
  onSuccess: () => {
    markContentChanged();                                       // see below
    queryClient.invalidateQueries({ queryKey: ['admin'] });     // refresh dashboard lists and counts
    queryClient.invalidateQueries({ queryKey: ['portfolio'] }); // refresh the public site
    toast.success('Changes saved');
    navigate(`/admin/${resource}`);
  },
});
```

`invalidateQueries` marks cached data as old, so it reloads next time it's shown. That's how the public site updates right after you save.

`markContentChanged()` matters after deploying. Vercel's CDN keeps a copy of your public data for about a minute (Part 10). After you edit, your browser adds `?fresh=...` to its requests for 10 minutes, which skips the CDN copy, so **you** see your change immediately. Visitors see it within a minute.

### Two small React lessons

**The `key` trick.** React reuses a component when only the URL parameter changes, which could carry form values from one item into the next. `ResourceForm.jsx` prevents this:

```jsx
return <ResourceForm key={`${resource}:${id ?? 'new'}`} resource={resource} id={id} />;
```

A new `key` makes React throw away the old form and build a fresh one.

**Confirm before deleting.** `window.confirm(...)` asks "Delete ...? This can't be undone." before anything is removed.

---

## Check that it works

- [ ] A new education entry appears in the Journey section of the public site.
- [ ] Hiding a project removes it from the public site, but it stays in the dashboard list with a "Hidden" badge.
- [ ] Saving with an empty required field shows a message under that field and doesn't save.
- [ ] An experience whose end date is before its start date is refused.

## If something goes wrong

| Problem | Fix |
|---|---|
| The month picker is a plain text box | Firefox doesn't support month pickers. Type the month as `2025-06`. |
| A project's link ends in `-2` | Another project already uses that URL name, so the server added a number. Rename one of them, or edit the URL name field. |
| A change doesn't show on the public site | Refresh the page. Locally there's no CDN, so it's always immediate. |

## Questions you might be asked

**What does CRUD mean?** Create, Read, Update, Delete: the four basic operations on stored data, mapped here to POST, GET, PUT and DELETE.

**Why validate on the server if the form already checks?** Anyone can bypass the browser and send requests directly. Browser checks are for convenience. Server checks are for safety.

**What is a factory function?** A function that creates and returns other functions or objects. `createCrudController` returns the five handlers for any model.

**What is a closure?** A function that remembers the variables from where it was created, like each handler remembering its `Model`.

**What does invalidateQueries do?** It marks cached data as outdated, so TanStack Query fetches it again the next time it's used.

**PUT or PATCH?** PUT sends the whole object, and PATCH sends only the changed fields. The forms here always send every field, so PUT fits.
