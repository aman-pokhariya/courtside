# Part 6: Admin login on the server

**At the end of this part** you have one admin account, the API can log you in and out, and every admin route is locked for everyone else.

This is the most important part for interviews and your viva, so take your time.

---

## Things you do by hand

1. Open `server/.env` and fill in these two lines. Use a password of 10 or more characters that you don't use anywhere else:

   ```
   ADMIN_EMAIL=you@example.com
   ADMIN_PASSWORD=a-long-password-only-you-know
   ```

2. Create the account:

   ```bash
   npm run create-admin
   ```

   You should see `Created the admin account. You can now log in as you@example.com.`

3. **Delete the `ADMIN_PASSWORD` line** from `server/.env`. The database only keeps a hash of it (explained below), so the plain password shouldn't sit in a file.

4. Restart `npm run dev`.

5. **Test the lock with Thunder Client:**
   - `GET http://localhost:5000/api/admin/stats` answers **401**, because you aren't logged in.
   - `POST http://localhost:5000/api/auth/login` with *Body* > *JSON*: `{ "email": "you@example.com", "password": "your password" }` answers **200** and sets a cookie (see the *Cookies* tab).
   - `GET http://localhost:5000/api/admin/stats` now answers **200**, because Thunder Client sends the cookie back.

6. **Run the automated tests:**

   ```bash
   npm test
   ```

   All 24 should pass. The tests use a temporary in-memory MongoDB. Its program (about 280 MB) is already downloaded on your laptop, so it starts fast.

**Forgot your password later?** Put a new `ADMIN_PASSWORD` in `.env` and run `npm run create-admin` again. It updates the existing account.

---

## The files in this part

| File | What it does |
|---|---|
| `server/src/models/Admin.js` | The admin's email and password hash |
| `server/src/scripts/createAdmin.js` | Creates or resets the one admin account |
| `server/src/controllers/auth.controller.js` | Login, logout and "who am I" |
| `server/src/routes/auth.routes.js` | `/api/auth/login`, `/logout` and `/me` |
| `server/src/utils/authCookie.js` | Creates, reads and clears the login cookie |
| `server/src/middleware/requireAdmin.js` | The lock in front of every admin route |
| `server/src/middleware/rateLimit.js` | Limits how often someone can try passwords |
| `server/src/middleware/noStore.js` | Stops browsers and CDNs from keeping private answers |
| `server/tests/api.test.js` | 24 automated checks of the whole API |

---

## How it works

### Authentication and authorisation

- **Authentication** answers "who are you?" Logging in proves you're the admin.
- **Authorisation** answers "are you allowed to do this?" Only the admin may change content.

### Why there is no sign-up page

There's no `/api/auth/register` route at all, and a test checks that. The admin account exists only because **you ran a script on your own computer**, with access to your own database. Nobody on the internet can create an account, so nobody else can ever become admin. Visitors don't need accounts, because everything public is readable without one.

### Hashing passwords

The database never stores your password. It stores a **hash**:

```js
const passwordHash = await bcrypt.hash(password, 12);
// "my-secret-password" becomes something like "$2b$12$Kz9...M5u" (60 characters)
```

- A hash is **one-way**. You can't turn it back into the password, even with the code.
- To check a login, bcrypt hashes what was typed in the same way and compares the results.
- bcrypt adds a random **salt** to every hash, so two people with the same password get different hashes.
- The `12` is the **cost**: bcrypt repeats its work 2¹² times. One login takes a fraction of a second, but an attacker trying millions of guesses would need years.
- We use **bcryptjs**, written in plain JavaScript, so it installs on Windows without extra build tools.

If your database ever leaked, attackers would get hashes, not passwords.

### What happens when you log in

Here's `auth.controller.js`, step by step:

```js
export async function login(req, res) {
  const { email, password } = req.body;  // already checked by Zod (Part 8)

  // 1. Find the admin, and explicitly ask for the hidden hash field
  const admin = await Admin.findOne({ email }).select('+passwordHash');

  // 2. Compare. If there's no such admin, compare against a dummy hash anyway
  const passwordMatches = await bcrypt.compare(password, admin?.passwordHash ?? DUMMY_HASH);

  // 3. Same message for "unknown email" and "wrong password"
  if (!admin || !passwordMatches) throw new HttpError(401, 'Invalid email or password');

  // 4. Give the browser a signed token inside a cookie
  setAuthCookie(res, admin._id);
  res.json({ admin: { email: admin.email } });
}
```

Two small details make it harder to attack:

- **The same error message** for a wrong email and a wrong password, so attackers can't find out which emails exist.
- **The dummy hash.** bcrypt is slow on purpose. If unknown emails skipped it, they would answer faster, and an attacker could time responses to discover real emails. Comparing against a dummy hash makes both cases take the same time.

### JWT: the signed wristband

After login, the server creates a **JSON Web Token**. Think of it as a festival wristband: it proves you paid without checking a list every time.

A JWT has three parts separated by dots, `header.payload.signature`:

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9 . eyJzdWIiOiI2NzIw...In0 . 3q2-7xP...
        header                              payload                signature
```

The payload, decoded:

```json
{ "sub": "6720f1c2a1b2c3d4e5f60718", "iat": 1761721200, "exp": 1762326000 }
```

- `sub` is your admin id, `iat` is when it was issued, and `exp` is when it expires (7 days later).
- The **signature** is made from the header, payload and your `JWT_SECRET`. Change one letter of the payload and the signature no longer matches. Without the secret, nobody can make a valid token.
- A JWT is **signed, not encrypted**. Anyone can read the payload, so never put secrets in it.

`authCookie.js` creates it:

```js
jwt.sign({ sub: String(adminId) }, config.JWT_SECRET, { algorithm: 'HS256', expiresIn: '7d' });
```

### The cookie and its flags

The token travels in a cookie named `portfolio_session`:

```js
{
  httpOnly: true,         // JavaScript in the browser can never read it
  secure: config.isProd,  // online, it's only sent over HTTPS
  sameSite: 'strict',     // never sent with requests that start on other websites
  maxAge: 7 days,         // the browser forgets it after a week
  path: '/',
}
```

- **httpOnly** is why we use a cookie instead of `localStorage`. If an attacker ever managed to run a script on your page (XSS), it still couldn't read the token.
- **sameSite: 'strict'** blocks **CSRF**, an attack where another website tricks your browser into sending a request to your API while you're logged in. The browser won't attach the cookie to those requests.
- The browser sends the cookie **automatically** with every request to your site. The React code never touches the token.

### The lock: requireAdmin

```js
export function requireAdmin(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE];
  if (!token) return res.status(401).json({ message: 'Please log in first' });

  const adminId = readAdminId(token);   // checks the signature and expiry
  if (!adminId) return res.status(401).json({ message: 'Your session has expired, please log in again' });

  req.adminId = adminId;
  next();                               // allowed: continue to the route
}
```

And in `app.js`, **one line locks every admin route at once**:

```js
app.use('/api/admin', requireAdmin, adminRoutes);
```

You'll add routes to `admin.routes.js` in Part 8, and none of them needs to remember to check the login, because the whole `/api/admin` path is behind the lock.

### "Who am I?" and logout

- `GET /api/auth/me` sits behind the lock too. The dashboard calls it on load, because JavaScript can't read an httpOnly cookie to check by itself (Part 7).
- `POST /api/auth/logout` tells the browser to delete the cookie.
- To log out **every** device at once, for example if you think your password leaked, change `JWT_SECRET`. Every old token stops working instantly.

### Rate limiting

`rateLimit.js` counts requests per IP address:

| Limiter | Limit | Why |
|---|---|---|
| `loginLimiter` | 5 failed logins per 15 minutes | Stops password guessing. Successful logins don't count. |
| `contactLimiter` | 5 messages per hour | Stops contact-form spam (Part 9) |
| `apiLimiter` | 300 requests per 15 minutes | A general safety net for the whole API |

After the limit, the API answers **429 Too Many Requests**. The counts are kept in memory, so restarting the server resets them.

### Other protections

- **Helmet** adds safe HTTP headers to every response, like telling browsers not to guess file types.
- **noStore** adds `Cache-Control: no-store` to login and admin answers, so no browser or CDN keeps a copy of private data.

### The automated tests

`server/tests/api.test.js` starts a temporary MongoDB, creates a test admin, and checks 24 things, including:

- every admin route answers 401 without a cookie, and a token signed with the wrong secret is rejected;
- `/api/auth/register` doesn't exist;
- a wrong password and an unknown email get exactly the same message;
- the cookie really is httpOnly and SameSite=Strict;
- the sixth failed login in a row is blocked with 429.

Tests like these let you change code without being afraid of breaking security.

---

## Check that it works

- [ ] `npm run create-admin` created your account, and you deleted `ADMIN_PASSWORD` from `.env`.
- [ ] In Thunder Client, admin routes answer 401 before login and 200 after.
- [ ] `npm test` shows `pass 24` and `fail 0`.

## If something goes wrong

| Problem | Fix |
|---|---|
| `ADMIN_PASSWORD must be at least 10 characters long` | Choose a longer password. |
| You're logged out every time the server restarts | `JWT_SECRET` is missing from `.env`, so a temporary one is made at each start. Run `npm run setup` or add one yourself. |
| `Too many failed login attempts` | Wait 15 minutes, or restart `npm run dev` to reset the counter. |
| Forgot the password | Set a new `ADMIN_PASSWORD` and run `npm run create-admin` again. |

## Questions you might be asked

**What's the difference between hashing and encryption?** Encryption can be reversed with a key. Hashing is one-way: you can only compare a new hash with the stored one.

**What is a salt?** Random data mixed into each hash, so identical passwords produce different hashes and precomputed tables of hashes are useless.

**What's inside a JWT, and can a user read it?** A header, a payload with claims like the user id and expiry, and a signature. Anyone can read the payload, but nobody can change it without the secret.

**Why store the token in an httpOnly cookie instead of localStorage?** JavaScript can't read httpOnly cookies, so a cross-site scripting attack can't steal the token.

**What is CSRF, and how does SameSite help?** CSRF tricks a logged-in browser into sending a request from another site. With SameSite=Strict, the browser doesn't attach the cookie to requests that start on other sites.

**How do you stop someone from creating an admin account?** There is no sign-up route. The single admin is created by a script run by the owner.

**What does rate limiting protect against?** Brute-force password guessing and spam, by limiting how many requests one IP address can make in a time window.
