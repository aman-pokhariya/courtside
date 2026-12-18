# Part 7: The dashboard shell

**At the end of this part** you can log in to your dashboard in the browser, stay logged in after a refresh, see an overview of your content, and log out.

---

## Things you do by hand

1. Run `npm run dev` and open http://localhost:5173/admin. You're sent to the login page, because you aren't logged in yet.
2. Log in with the email and password from Part 6. You land on the **Overview**.
3. Refresh the page. You stay logged in, because the cookie is still there.
4. Click **Log out** at the bottom of the sidebar.
5. Now open http://localhost:5173/admin/projects directly. You're sent to the login page, and after logging in you land back on **Projects**, the page you originally asked for.
6. Shrink the window to phone size. The sidebar becomes a menu behind the ☰ button.

---

## The files in this part

| File | What it does |
|---|---|
| `client/src/hooks/useAuth.js` | `useMe()` asks "who am I?", `useLogout()` logs out |
| `client/src/pages/admin/Login.jsx` | The login form |
| `client/src/layouts/AdminLayout.jsx` | Login check, sidebar and phone menu around every dashboard page |
| `client/src/pages/admin/Dashboard.jsx` | The overview: counts, checklist and setup status |
| `client/src/pages/admin/components/*` | Page headers and shared loading, error and empty boxes |
| `client/src/lib/queryClient.js` | Sends you to login if your session expires mid-use |
| `server/src/controllers/dashboard.controller.js` | `GET /api/admin/stats` for the overview |

---

## How it works

### Asking "who am I?"

The login cookie is httpOnly, so React **can't read it** (that's the point, see Part 6). Instead, the dashboard asks the server:

```js
// hooks/useAuth.js
export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: authApi.me, retry: false });
}
```

The browser attaches the cookie automatically. The server answers with your email (200) or "please log in" (401).

### The layout decides what to show

`AdminLayout.jsx` wraps every dashboard page and handles three situations:

```jsx
const { data: admin, isPending, isError, error } = useMe();

if (isPending) return <FullPageSpinner label="Checking your login…" />;

if (isError && error?.response?.status !== 401) return <ErrorBox ... />; // server trouble

if (!admin) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;

return ( /* sidebar + <Outlet /> for the current page */ );
```

`state={{ from: ... }}` remembers where you were going, so the login page can send you back there.

### The most important idea in this part

**Hiding the dashboard in React is only for convenience. It is not security.**

Anyone can open the browser's developer tools and force the dashboard pages to appear. They'd see empty screens, because every request those pages make goes to `/api/admin/...`, and the server's `requireAdmin` lock answers 401 to every one of them. The real protection lives on the server, in Part 6. The React check just gives you, the real admin, a smooth experience.

### Logging in

`Login.jsx` uses React Hook Form for the inputs and `useMutation` to send them:

```jsx
const login = useMutation({
  mutationFn: authApi.login,
  onSuccess: (loggedInAdmin) => {
    queryClient.setQueryData(['me'], loggedInAdmin);  // remember who's logged in
    toast.success('Welcome back!');
  },
});

if (admin) return <Navigate to={location.state?.from ?? '/admin'} replace />;
```

- A **query** (`useQuery`) reads data. A **mutation** (`useMutation`) changes something on the server.
- Saving the admin into the `['me']` cache makes the `<Navigate>` line run, which opens the dashboard without another request.
- Server messages appear in the red box, for example *"Invalid email or password"* or *"Too many failed login attempts"*.
- The eye button switches the password field between hidden and visible.

### When the session expires mid-use

Your cookie lasts 7 days. If it expires while you're editing, the next admin request answers 401. `lib/queryClient.js` watches every request:

```js
function handleSessionExpired(error) {
  if (error?.response?.status === 401 && error?.config?.url?.startsWith('/admin')) {
    queryClient.setQueryData(['me'], null);   // forget the admin
  }
}
```

With no admin in the cache, `AdminLayout` sends you to the login page.

### Logging out

`useLogout()` calls the API to delete the cookie, clears the `['me']` and `['admin', ...]` caches so no private data stays in memory, and goes to the login page.

### Visitors never download the dashboard

In `App.jsx`, dashboard pages are loaded with `lazy()`:

```js
const AdminLayout = lazy(() => import('./layouts/AdminLayout.jsx'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard.jsx'));
```

The build puts each into its own small file. A visitor reading your portfolio never downloads them. While a lazy page downloads, `<Suspense fallback={...}>` shows the spinner. Run `npm run build` in `client/` and you'll see files like `Dashboard-xxxx.js` and `Login-xxxx.js` listed separately.

### The sidebar

- `NavLink` knows whether its link is the current page, so the active item turns amber.
- On big screens the sidebar is always visible and stays in place while the page scrolls (`sticky top-0 h-screen`).
- On phones, a top bar with a ☰ button opens the same sidebar as a drawer over a dark backdrop. Clicking any link, the backdrop or ✕ closes it.

### The overview page

`Dashboard.jsx` makes two requests:

- `GET /api/admin/stats` returns how many items each collection has, plus which services are configured:

  ```json
  {
    "counts": { "projects": 3, "hiddenProjects": 0, "skills": 14, "experiences": 0, "educations": 0, "certificates": 0 },
    "setup": { "uploads": false, "contactEmail": false }
  }
  ```

- `GET /api/admin/profile` returns your profile.

From these it builds:

- **cards** linking to each section with its count;
- a **Getting started** checklist with a progress bar: photo, resume, a project, education, five skills;
- a **Setup status** box that turns green as you finish Part 9.

---

## Check that it works

- [ ] `/admin` sends you to login when logged out, and to the overview when logged in.
- [ ] A refresh keeps you logged in, and **Log out** really logs you out.
- [ ] After logging out, the browser's back button doesn't show your data.
- [ ] The phone-size menu opens and closes.

## Questions you might be asked

**Can a hacker see your dashboard by editing the JavaScript?** They can make the empty pages appear, but every request for data or changes is checked by the server and fails with 401. Security has to be enforced on the server.

**How does the frontend know you're logged in if it can't read the cookie?** It calls `/api/auth/me`. The browser sends the cookie, and the server says who you are.

**What's the difference between a query and a mutation?** A query reads data and can be cached. A mutation changes data on the server, like logging in or saving a project.

**What is lazy loading?** Loading code only when it's needed. The dashboard's code downloads only when someone opens `/admin`.

**What's the difference between `<Navigate>` and `useNavigate()`?** `<Navigate>` redirects while rendering. `useNavigate()` gives you a function to change pages from an event, like after a save.
