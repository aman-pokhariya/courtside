# Part 4: React foundations: routing and data loading

**At the end of this part** you understand how the React app starts, how it decides which page to show, and how it loads data from the API with proper loading and error states.

---

## Things you do by hand

Nothing to set up. Explore instead:

1. Run `npm run dev` and open http://localhost:5173.
2. Press **F12**, open the **Network** tab, and reload. Find the request to `portfolio`. Click it to see the JSON the page was built from.
3. See the error screen on purpose. Stop everything with Ctrl + C, then start **only the website**:

   ```bash
   npm run dev --prefix client
   ```

   Reload the page. You'll see the loading animation for about 20 seconds while it retries, then a friendly error with a **Try again** button. Press Ctrl + C and go back to `npm run dev`.

---

## The files in this part

| File | What it does |
|---|---|
| `client/index.html` | The single HTML page, plus fonts and link-preview tags |
| `client/src/main.jsx` | Starts React and wraps the app in "providers" |
| `client/src/App.jsx` | Every page and its URL |
| `client/src/index.css` | Tailwind, the colour theme and reusable classes |
| `client/src/layouts/PublicLayout.jsx` | Navbar + page + footer around every public page |
| `client/src/api/client.js` | The Axios instance and friendly error messages |
| `client/src/api/public.js` | Functions that call the public API |
| `client/src/lib/queryClient.js` | TanStack Query settings |
| `client/src/hooks/usePortfolio.js` | One hook that loads the portfolio |
| `client/src/pages/public/Home.jsx` | The home page |
| `client/src/pages/public/components/PageLoader.jsx`, `LoadError.jsx`, `EmptyPortfolio.jsx` | Loading, error and empty screens |
| `client/src/components/ScrollManager.jsx` | Scrolls to the top or to a `#section` when the URL changes |

---

## How it works

### A single-page app

There's only one HTML file, `index.html`, with an empty `<div id="root">`. React draws everything inside it. When you move between pages, React swaps components without asking the server for a new HTML page, which feels instant. That's a **single-page app (SPA)**.

### main.jsx: providers

```jsx
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>   {/* data loading and caching */}
      <BrowserRouter>                            {/* reads the URL */}
        <App />
      </BrowserRouter>
      <Toaster />                                {/* the small pop-up messages */}
    </QueryClientProvider>
  </StrictMode>,
);
```

A **provider** makes something available to every component inside it. Any component can now load data or read the URL.

`StrictMode` runs extra checks during development. It deliberately runs some code twice to catch mistakes. Production runs everything once.

### App.jsx: which page for which URL

```jsx
<Routes>
  <Route element={<PublicLayout />}>                      {/* frame for public pages */}
    <Route index element={<Home />} />                    {/* "/" */}
    <Route path="projects/:slug" element={<ProjectDetail />} />
    <Route path="*" element={<NotFound />} />             {/* anything else */}
  </Route>

  <Route path="admin/login" element={<Login />} />
  <Route path="admin" element={<AdminLayout />}>          {/* frame for the dashboard */}
    <Route index element={<Dashboard />} />
    <Route path="profile" element={<ProfilePage />} />
    <Route path=":resource" element={<ResourceList />} />
    <Route path=":resource/new" element={<ResourceForm />} />
    <Route path=":resource/:id" element={<ResourceForm />} />
  </Route>
</Routes>
```

- A **layout route** has no path of its own. It draws a frame, and the child page appears where the layout puts `<Outlet />`.
- `:slug`, `:resource` and `:id` are **URL parameters**. In `/projects/moon-animation`, `slug` is `moon-animation`. A page reads it with `useParams()`.
- `*` catches every unknown URL and shows the 404 page.

### Loading data with TanStack Query

Loading data by hand means juggling `useState` for the data, a loading flag and an error, plus `useEffect` to fetch. TanStack Query does all of that:

```js
// hooks/usePortfolio.js
export function usePortfolio() {
  return useQuery({
    queryKey: ['portfolio'],     // the name of this data in the cache
    queryFn: fetchPortfolio,     // how to load it
    staleTime: 5 * 60_000,       // treat it as fresh for 5 minutes
  });
}
```

Any component can call `usePortfolio()`. The navbar, the footer and the home page all do, but **only one request is made**, because they share the cached result under the key `['portfolio']`.

`useQuery` gives back everything a page needs:

```jsx
// pages/public/Home.jsx
const { data, isPending, isError, error, refetch } = usePortfolio();

if (isPending) return <PageLoader />;
if (isError) return <LoadError error={error} onRetry={refetch} />;
if (!data.profile) return <EmptyPortfolio />;
// ...otherwise show the sections
```

### Retries and the sleeping server

On Render's free plan the API falls asleep after 15 minutes without visitors and takes about a minute to wake up. `lib/queryClient.js` retries failed requests a few times, waiting a little longer each time:

```js
retry: (failureCount, error) => {
  const status = error?.response?.status;
  if (status && status < 500) return false; // a 404 won't fix itself
  if (status === 503) return false;         // "not set up" won't fix itself either
  return failureCount < 4;
},
retryDelay: (attempt) => Math.min(1500 * 2 ** attempt, 15_000),
```

`PageLoader` waits 2.5 seconds before showing *"The server is waking up..."*, so a fast load never flashes that message. In Part 10 you'll see how the CDN hides most of this wait anyway.

### Axios and friendly errors

`api/client.js` creates one Axios instance:

```js
export const api = axios.create({ baseURL: '/api', timeout: 70_000 });
```

`baseURL: '/api'` works everywhere: Vite forwards it on your laptop, and Vercel forwards it online. `getErrorMessage()` turns any failure into one sentence for the screen, preferring the server's own message, like *"The database is not connected..."*.

### Styling with Tailwind CSS 4

Tailwind gives you small classes like `mt-4` (margin-top), `text-xl` and `md:grid-cols-2` (two columns from medium screens up), so you style elements without writing much CSS.

In `index.css`, the theme defines your colours once:

```css
@theme {
  --color-ink-950: #05090d;   /* page background: the deep sea from your old background */
  --color-accent: #f0a500;    /* the amber from your old site */
  --color-coral: #ff7a59;     /* from the sunset sky */
  --color-sea: #3fb8af;       /* from the water */
}
```

Each variable becomes classes automatically: `bg-ink-950`, `text-accent`, `border-coral/40` (40% opacity) and so on. Things used everywhere get their own class in the `@layer components` block: `.btn`, `.btn-primary`, `.glass` (the frosted cards), `.input`, `.chip`.

### Faster images

Your old background `bg.png` was 2.3 MB. It was converted into three WebP files (25 KB, 51 KB and 88 KB), and your photo became a 58 KB WebP. The hero uses `srcSet`, so a phone downloads the small file and a big monitor gets the large one:

```jsx
<img
  src="/images/hero-1600.webp"
  srcSet="/images/hero-960.webp 960w, /images/hero-1600.webp 1600w, /images/hero-2560.webp 2560w"
  sizes="100vw"
/>
```

Files in `client/public/` are served as they are, so `/images/aman.webp` is `client/public/images/aman.webp`.

---

## Check that it works

- [ ] The Network tab shows exactly one `portfolio` request when you load the home page.
- [ ] With only the website running, the page ends on the error card instead of a blank screen.
- [ ] Visiting http://localhost:5173/anything shows the 404 page.

## Questions you might be asked

**What is a single-page application?** A site with one HTML page, where JavaScript swaps the content when the URL changes instead of loading new pages from the server.

**What does useQuery give you that useEffect doesn't?** Caching, request sharing between components, loading and error states, retries and easy refetching, without writing that logic yourself.

**What is a custom hook?** A function starting with `use` that bundles React logic so many components can reuse it, like `usePortfolio()`.

**What is a layout route?** A route that draws shared parts, like the navbar, and shows the current child page through `<Outlet />`.

**Why WebP and srcSet?** WebP files are much smaller than PNG or JPEG, and `srcSet` lets each device download only the size it needs.
