# Part 5: The public website sections

**At the end of this part** you understand every section a visitor sees: hero, about, skills, projects, journey, certificates, contact, the project page and the 404 page.

---

## Things you do by hand

Nothing to set up. Explore:

1. Open http://localhost:5173 and scroll slowly. Sections slide up as they appear, and the navbar highlights where you are.
2. Press **F12**, click the phone icon (*Toggle device toolbar*), and pick a phone. Open the menu with the ☰ button.
3. Click a project's **Details** link, then **All projects** to come back.
4. Visit http://localhost:5173/something-random to see the 404 page.

---

## The files in this part

| File | What it shows |
|---|---|
| `pages/public/sections/Hero.jsx` | Your name, headline, typing animation, buttons, social links and photo |
| `pages/public/sections/About.jsx` | Your bio and quick facts |
| `pages/public/sections/Skills.jsx` | Skills grouped by category, with icons |
| `pages/public/sections/Projects.jsx` and `components/ProjectCard.jsx` | The project grid |
| `pages/public/sections/Journey.jsx` | Experience and education timelines |
| `pages/public/sections/Certificates.jsx` | Certificate cards |
| `pages/public/sections/Contact.jsx` | Contact details and form (the sending part is Part 9) |
| `pages/public/ProjectDetail.jsx` | One project's own page |
| `pages/public/NotFound.jsx` | The 404 page |
| `pages/public/components/Navbar.jsx`, `Footer.jsx`, `SectionHeading.jsx` | Shared page parts |
| `components/Reveal.jsx` | The slide-up animation |
| `components/Markdown.jsx`, `LazyMarkdown.jsx` | Safe formatting for your bio and write-ups |
| `components/TechIcon.jsx`, `lib/techIcons.js` | Automatic icons for skills |
| `components/SocialLinks.jsx`, `Logo.jsx`, `OrbitLoader.jsx` | Small shared pieces |
| `hooks/useTypewriter.js`, `useActiveSection.js`, `useDelayedFlag.js`, `usePageTitle.js` | Reusable behaviour |
| `lib/format.js`, `lib/images.js` | Date formatting and Cloudinary image sizes |

All paths are inside `client/src/`.

---

## How it works

### Components and props

A component is a function that returns what to show. **Props** are its inputs:

```jsx
// Home.jsx passes data down...
<Hero profile={profile} hasProjects={projects.length > 0} />

// ...and Hero.jsx reads it
export default function Hero({ profile, hasProjects }) { ... }
```

Data flows **down** from `Home` to each section. Sections don't fetch anything themselves.

### Showing a section only when it has content

```jsx
{skills.length > 0 && <Skills skills={skills} />}
```

If you have no certificates yet, the certificates section and its navbar link simply don't appear. The navbar builds its links the same way in `getNavLinks()`.

### Lists need keys

```jsx
{group.items.map((skill) => (
  <li key={skill._id}>...</li>
))}
```

`key` tells React which item is which, so it updates only what changed. MongoDB's `_id` is perfect for it.

### The hero

- **Typing animation.** `useTypewriter(roles)` types each role from your profile letter by letter, waits, deletes it and moves on. It uses `setTimeout` inside `useEffect`, and the function returned from the effect clears the timer. That cleanup step prevents timers from piling up.
- **The orbiting moon.** The little moon circling your photo is a nod to your first CSS project. It's the same trick: an element inside a container that rotates forever with a CSS animation.
- **Photo fallback.** Until you upload a photo in the dashboard, the hero uses `/images/aman.webp`.
- **The resume button** only appears once you upload a resume (Part 9).
- **Open to opportunities.** Tick it in your profile and a green badge with a pulsing dot appears.

### The navbar

- It turns solid once you scroll, using a scroll listener added in `useEffect` and removed in the cleanup.
- `useActiveSection()` uses **IntersectionObserver**, a browser feature that reports when elements enter the screen, to highlight the section you're reading.
- On the home page, links are plain `#about` anchors. On other pages, they're `<Link to="/#about">`, which goes home first. `ScrollManager` then scrolls to the section.
- On phones, the ☰ button toggles the menu. `aria-expanded` tells screen readers whether it's open.

### Skills with automatic icons

`Skills.jsx` groups the flat list by category, in the order from `lib/constants.js`. `getTechIcon(name)` in `lib/techIcons.js` looks the name up in a map, so "React" shows the React logo and "MongoDB" the MongoDB leaf. Unknown names get a generic code icon, so you never pick icons by hand.

Only the icons listed in that file end up in the final website. The build removes all others, which is called **tree-shaking**.

### Project cards

Each card shows the cover image, or, until you upload one, a sunset-coloured placeholder with the title. A simple score from the title's letters picks one of four gradients, so each card always gets the same colour. Tech chips show the first five technologies plus "+2" if there are more.

### The project page

`ProjectDetail.jsx` reads the slug from the URL with `useParams()` and fetches that one project. If you arrived from the home page, the card's data is already cached, so `placeholderData` shows the title and summary **instantly** while the full write-up loads. A 404 from the API shows a "Project not found" page.

### Safe Markdown

Your bio and project write-ups are **Markdown**: `**bold**`, `- lists`, `## headings`, `[links](https://...)`. `react-markdown` turns them into HTML safely:

- it **never runs raw HTML** written in the text, so a `<script>` tag would just be ignored;
- it removes dangerous links like `javascript:...`.

Displaying text from a database without these protections is how **XSS (cross-site scripting)** attacks happen.

`LazyMarkdown.jsx` loads the Markdown library in the background with `lazy()`, because it's fairly big and nothing at the top of the page needs it. Until it arrives, the text shows as plain paragraphs. That's **code splitting**, and you'll see it again in Part 7.

### Animations, done politely

- `Reveal.jsx` wraps a section and adds the class `is-visible` the first time IntersectionObserver sees it. CSS does the actual slide-up.
- People who turn on "reduce motion" in their phone or computer settings get no animations at all. That's the `prefers-reduced-motion` block at the end of `index.css`, and `useTypewriter` checks it too.

### Dates without timezone surprises

Dates are stored as the first of a month at midnight UTC. `lib/format.js` formats them in UTC on purpose. Otherwise a visitor in the USA, where it's still the previous day, would see "April" for a date that's "May" in India.

### Accessibility basics used everywhere

- Images have `alt` text. Decorative ones use `alt=""` so screen readers skip them.
- Icon-only buttons, like the social links, have `aria-label` text.
- Keyboard users see an amber outline on whatever they've focused (`:focus-visible` in `index.css`).

---

## Check that it works

- [ ] Every section slides in as you scroll, and the navbar highlight follows you.
- [ ] On a phone-sized screen there's no sideways scrolling, and the menu opens and closes.
- [ ] A project's page shows its write-up, and its "Live" link opens your old demo.
- [ ] Turning on reduced motion (Windows: Settings > Accessibility > Visual effects > Animation effects off) stops the animations.

## Questions you might be asked

**What are props?** Inputs passed from a parent component to a child, like function arguments.

**Why do lists need a key?** So React can tell items apart and update only the ones that changed.

**What is useEffect's cleanup function for?** It undoes what the effect set up, like clearing a timer or removing a listener, so nothing keeps running after the component disappears.

**What is IntersectionObserver?** A browser API that tells you when an element enters or leaves the screen. It's much cheaper than checking positions on every scroll.

**How do you stop XSS when showing content from the database?** Don't insert raw HTML. React escapes text by default, and react-markdown ignores raw HTML and strips unsafe links.

**What is code splitting?** Splitting the JavaScript into several files so each page downloads only what it needs.
