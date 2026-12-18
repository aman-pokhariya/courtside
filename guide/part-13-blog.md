# Part 13: The blog

**At the end of this part** you can write posts in Markdown from the dashboard, keep them as drafts until they're ready, and visitors can read them at `/blog`, filter them by tag, and see your latest three on the home page.

---

## Things you do by hand

1. `npm run seed` added a starter post, **saved as a draft**, about how you rebuilt this portfolio. Open Dashboard > **Blog posts**, read it, change anything you like (it's written in your voice, so make sure it sounds like you), tick **Publish** and save.
2. Check http://localhost:5173: a **Writing** section appears on the home page, and **Blog** appears in the navbar.
3. Write a second post. Ideas: what you learned building the login system, a bug that took you a day to find, or notes from a course.

> Already seeded your database before this part? The starter post isn't added to an existing database. Just write your first post from the dashboard.

---

## The files in this part

| File | What it does |
|---|---|
| `server/src/models/Post.js` | The shape of a post |
| `server/src/validators/schemas.js` | `postSchema` checks every post you save |
| `server/src/controllers/resources.controller.js` | Unique URL names, reading time and publish date |
| `server/src/controllers/public.controller.js` | `GET /api/public/posts` and `/posts/:slug` |
| `client/src/pages/admin/resources.js` | The post form, from the same config as everything else |
| `client/src/pages/public/Blog.jsx` | The `/blog` page with tag filters |
| `client/src/pages/public/PostDetail.jsx` | One post |
| `client/src/pages/public/sections/Writing.jsx` | The latest posts on the home page |
| `client/src/pages/public/components/PostCard.jsx` | A post in a list |

---

## How it works

### Reusing what you built in Part 8

The blog needed almost no new dashboard code. Adding `posts` to `resources.js` and to the server's list of collections gave it a list page, a form, validation, image uploads and delete, all from the CRUD factory:

```js
['posts', postController, postSchema, false],   // server/src/routes/admin.routes.js
```

That's the payoff of building a config-driven dashboard.

### What happens when you save a post

The post controller's `prepare` function fills in three things before saving:

```js
prepare: async (data, existing) => ({
  ...data,
  slug: await uniqueSlug(Post, data.slug || data.title, existing?._id, 'post'),
  readingMinutes: readingMinutes(data.content),
  publishedAt: data.publishedAt ?? existing?.publishedAt ?? (data.published ? new Date() : null),
}),
```

- **slug:** the URL name, made from the title and kept unique, like projects.
- **readingMinutes:** the number of words divided by 200, the usual reading speed online. It's worked out once when you save, so lists don't need to download the whole post to show "4 min read".
- **publishedAt:** the date you picked, or the date it was first published. Unpublishing and publishing again keeps the original date.

### Drafts are invisible

Every public query asks for `{ published: true }`. A draft's URL answers 404 even if someone guesses it, and drafts never appear in the AI chat's knowledge either.

### Lists don't carry the full post

`GET /api/public/posts` uses `.select('-content -views')`: titles, summaries and dates only. The full text is downloaded only when someone opens the post. When they do, the post page first shows the title from the list it already has (`placeholderData`), then fills in the content.

---

## Check that it works

- [ ] A draft doesn't appear on the site, and its URL shows "Post not found".
- [ ] Publishing it adds the Writing section and the Blog link.
- [ ] Clicking a tag on `/blog` shows only posts with that tag.
- [ ] Markdown looks right: headings, lists, code and links.

## If something goes wrong

| Problem | Fix |
|---|---|
| "That slug is already used" | Another post has that URL name. Change the URL name field, or leave it empty. |
| The post shows yesterday's date | Dates are shown in UTC, like everywhere on the site. A post published at 3am in India is still the previous day in UTC. Set a publish date if you want a specific one. |

## Questions you might be asked

**How did you add a blog without writing new dashboard pages?** The dashboard reads a config file. Adding a `posts` entry, a Mongoose model and a Zod schema gave it list, create, edit and delete pages automatically.

**How are drafts kept private?** Every public query filters on `published: true`, so drafts are never returned, even if someone guesses the URL.

**Why store the reading time instead of calculating it on the page?** Lists don't download the post's text. Saving the number when the post is saved means lists can show it without the content.
