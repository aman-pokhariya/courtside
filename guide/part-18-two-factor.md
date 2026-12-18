# Part 18: Two-factor login

**At the end of this part** logging in to your dashboard needs your password **and** a 6-digit code from an app on your phone. Even if someone steals your password, they can't get in.

---

## Things you do by hand

1. Install an authenticator app on your phone: Google Authenticator, Microsoft Authenticator or 2FAS (all free).
2. Log in to the dashboard and open **Security** in the sidebar.
3. Click **Set up two-factor login**, scan the QR code with the app, and type the 6-digit code it shows. Click **Turn on**.
4. **Save the 8 recovery codes.** Download the .txt file or copy them into a password manager. Each one lets you in once if you lose your phone, and they won't be shown again.
5. Log out and in again: after your password, it asks for a code.

**Lost your phone and your recovery codes?** On your laptop, run:

```bash
npm run disable-2fa
```

It switches two-factor login off directly in the database. It needs `MONGODB_URI`, which only you have, so it's a safe way back in. Log in with your password, then set it up again.

> Do this on the live site too. Your laptop and Render share the same database, so turning it on in one place turns it on everywhere.

---

## The files in this part

| File | What it does |
|---|---|
| `server/src/utils/twoFactor.js` | Makes secrets, checks codes, makes and hashes recovery codes |
| `server/src/models/Admin.js` | The new hidden fields |
| `server/src/utils/authCookie.js` | The short-lived "password OK, code next" cookie |
| `server/src/controllers/auth.controller.js` | The second login step |
| `server/src/controllers/security.controller.js` | Turning it on and off, new recovery codes |
| `server/src/scripts/disableTwoFactor.js` | `npm run disable-2fa` |
| `client/src/pages/admin/Login.jsx` | The code step |
| `client/src/pages/admin/SecurityPage.jsx` | Dashboard > Security |

---

## How it works

### Something you know, something you have

A password is something you **know**. Your phone is something you **have**. Two-factor login asks for both, so a leaked password alone isn't enough.

### How the 6-digit codes work (TOTP)

When you scan the QR code, your phone and the server share a **secret**: 160 random bits, written in letters like `XONAAMZK33B6…`. Then, every 30 seconds, both do the same calculation:

```
step = number of 30-second steps since 1 January 1970
code = a 6-digit number cut out of HMAC-SHA1(secret, step)
```

HMAC is a "keyed hash": without the secret, nobody can work out the next code, even after seeing many old ones.

Same secret plus same time gives the same 6 digits on both sides, without anything being sent. This is the **TOTP** standard (Time-based One-Time Password, RFC 6238), which every authenticator app speaks. The `otpauth` library does the maths.

The QR code is just the secret in a standard link format, `otpauth://totp/Portfolio Dashboard:you@email?secret=…`, drawn as a picture by the `qrcode` library.

### Turning it on safely

1. **Setup** saves the new secret as `totpPendingSecret`. Nothing changes for logins yet.
2. **Enable** only works with a correct code from the app. That proves you scanned it correctly, so you can't lock yourself out with a typo.
3. Then the secret moves to `totpSecret`, and 8 recovery codes are created.

All these fields have `select: false` (Part 2), so normal queries never return them.

### Logging in, in two steps

```
POST /api/auth/login  { email, password }
  → password right, 2FA on: { twoFactorRequired: true } + a 5-minute "portfolio_2fa" cookie
POST /api/auth/2fa    { code }
  → code right: the normal session cookie
```

The `portfolio_2fa` cookie only proves "the password was correct, a few minutes ago". It's httpOnly like the session cookie, and is only sent to `/api/auth`.

**The audience claim.** Both cookies are JWTs signed with the same `JWT_SECRET`. Without care, someone could copy the half-way token into the session cookie and skip the code. So each token says what it's for, in the standard `aud` (audience) claim, and each check accepts only its own kind:

```js
jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'], audience: 'admin-session' });
```

A test tries exactly that trick and expects a 401.

### Three extra protections

- **Clock drift:** the server also accepts the code from just before or after, in case your phone's clock is a few seconds off (`window: 1`).
- **No replays:** the server remembers the time step of the last code used (`totpLastStep`) and refuses that code, or any older one, again. A code someone sees over your shoulder is useless.
- **Rate limits:** 5 wrong codes per 15 minutes. A million possible codes at that speed would take decades to guess.

### Recovery codes

They look like `4f9a-c21e-07bd`: 48 random bits each. Like passwords, only their **hashes** are stored, so a database leak doesn't reveal them. SHA-256 is enough here instead of bcrypt, because the codes are long and random, unlike passwords people choose. Each one is deleted after use.

### Why the secret isn't encrypted

The TOTP secret is stored as it is (but hidden by `select: false`). Encrypting it with a key from `JWT_SECRET` sounds safer, but your laptop and Render have *different* `JWT_SECRET`s while sharing one database, so each would lock the other out. Anyone who can read your database could already change your site's content, so the extra protection would be small. A bigger app would use a separate encryption key shared by every server.

### Changing security settings needs your password

Turning 2FA off or making new recovery codes asks for your password again, with its own rate limit. So someone who borrows your laptop while you're logged in still can't switch it off.

---

## Check that it works

- [ ] A wrong code shows "That code is not correct", and the 6th wrong try within 15 minutes is blocked.
- [ ] The same code can't be used twice.
- [ ] A recovery code works once, then says "not correct".
- [ ] `npm test` passes the "two-factor login" tests.

## If something goes wrong

| Problem | Fix |
|---|---|
| Every code is "not correct" | Your phone's clock is off. Turn on automatic date and time in the phone's settings. |
| "That took too long" | The half-way cookie lasts 5 minutes. Log in with your password again. |
| Locked out completely | `npm run disable-2fa` on your laptop, then log in with your password. |

## Questions you might be asked

**What is TOTP?** Time-based one-time passwords: the phone and server share a secret and each turn "secret + current 30-second step" into the same 6 digits.

**Why is the 2FA step a separate cookie, and why can't it be used as a session?** It only proves the password was right. Each JWT has an audience claim, and the session check only accepts session tokens.

**How do you stop a code being reused?** The server saves the time step of the last accepted code and refuses that step or any earlier one.

**Why hash recovery codes?** So a database leak doesn't reveal working codes. They're random and long, so a fast hash like SHA-256 is enough.

**What if the admin loses their phone?** They use a recovery code, or run a script with database access to switch 2FA off.
