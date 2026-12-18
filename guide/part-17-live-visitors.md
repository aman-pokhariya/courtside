# Part 17: The live visitor counter

**At the end of this part** your site shows "● 3 people here now", and the number changes the moment someone arrives or leaves, without storing anything about them.

---

## Things you do by hand

Locally there's nothing to do: open the site in two tabs and watch the count in the hero, the About tiles and the footer go from 1 to 2.

**When you deploy (Part 20):**

1. In Render > your service > *Environment*, set `ALLOWED_ORIGINS` to your website's address, for example `https://aman-pokhariya.vercel.app`. Then only your own site can open live connections.
2. If Render gave your API a different address than `aman-portfolio-api.onrender.com` (you already changed `client/vercel.json` in Part 10 if so), add an environment variable in **Vercel** too, then redeploy:

   ```
   VITE_LIVE_URL=wss://your-api-name.onrender.com/api/live
   ```

---

## The files in this part

| File | What it does |
|---|---|
| `server/src/realtime/liveVisitors.js` | The WebSocket server: counts connections and tells everyone |
| `server/src/server.js` | Attaches it to the same server and port as Express |
| `client/vite.config.js` | `ws: true` lets the dev proxy forward WebSockets |
| `client/src/features/live/liveSocket.js` | One connection per tab, reconnecting when needed |
| `client/src/features/live/LiveBadge.jsx` | `useLiveVisitors()` and the "● 3 people here now" pill |

---

## How it works

### HTTP vs WebSockets

Everything so far used HTTP: the browser asks, the server answers, and the conversation ends. For a live count, the server needs to speak first ("someone just arrived!"), and HTTP can't do that.

A **WebSocket** is a connection that stays open in both directions, like a phone call instead of letters. It starts as a normal HTTP request with the header `Upgrade: websocket`. The server agrees, and from then on either side can send a message at any time.

### The server

We use the `ws` library, which is small and fast. Instead of letting it grab every request, we decide which requests may upgrade:

```js
server.on('upgrade', (req, socket, head) => {
  if (pathname !== '/api/live') return reject(socket, 404, 'Not Found');
  if (!originAllowed(req.headers.origin)) return reject(socket, 403, 'Forbidden');
  if (tooManyConnections) return reject(socket, 503, 'Service Unavailable');
  wss.handleUpgrade(req, socket, head, (ws) => { /* count it, tell everyone */ });
});
```

**The count is just the number of open connections**, `wss.clients.size`. When one opens or closes, the server sends everyone `{"type":"count","count":3}`. It waits a quarter of a second first, so 20 people arriving together cause one message, not 20.

**Nothing is stored.** No database, no cookie, no name. The per-IP connection counter (to stop one person opening thousands of connections) lives in memory, and each entry is deleted when that person's last tab closes.

### The heartbeat

When a phone goes into a tunnel or a laptop sleeps, its connection doesn't always say goodbye, and the count would stay too high forever. So every 30 seconds the server **pings** each connection. A connection that didn't answer the previous ping is closed, and the count drops.

### The browser

`liveSocket.js` keeps **one** connection per tab, however many components show the count. Components subscribe with `useSyncExternalStore`, like the store in Part 14. When the connection closes (for example while Render wakes up), it tries again after 2 seconds, then 4, 8, 16… up to a minute. Waiting longer each time is called **exponential backoff**, and it avoids hammering a server that's struggling.

### Why production connects straight to Render

Vercel's rewrites (Part 10) forward normal requests, but they can't forward WebSockets. So:

| Where | The browser connects to |
|---|---|
| Your laptop | `ws://localhost:5173/api/live`, which Vite's proxy forwards to Express (`ws: true`) |
| Online | `wss://aman-portfolio-api.onrender.com/api/live`, straight to Render |

`wss://` is the encrypted version, like `https://`. Because the browser connects to a different website here, the server checks the `Origin` header against `ALLOWED_ORIGINS`, so other sites can't connect and inflate your number. No login cookie is involved, so the cookie rules from Part 10 don't matter for this connection.

### Free plan notes

- When Render is asleep, the counter connects about a minute later, once the server wakes. Until then it simply doesn't show.
- An open live connection counts as activity, so Render stays awake while someone has your site open. That's 750 free hours a month for one service, enough for it to run all month.

---

## Check that it works

- [ ] Two tabs show "2 people here now". Closing one updates the other within a second.
- [ ] Type `visitors` in the terminal.
- [ ] The dashboard's "On the site now" matches. (The dashboard itself doesn't count.)
- [ ] `npm test` passes "counts open connections and updates everyone when one leaves".

## If something goes wrong

| Problem | Fix |
|---|---|
| The count never appears locally | Restart `npm run dev` after any change to `vite.config.js`. Check the server terminal for errors. |
| The count never appears online | Open the browser console (F12). A 403 means `ALLOWED_ORIGINS` doesn't exactly match your site's address (no slash at the end). A failed connection means the Render address is different: set `VITE_LIVE_URL` in Vercel. |
| The count is higher than you expect | Each open tab counts, including yours. Connections that vanish are removed within a minute. |

## Questions you might be asked

**What's the difference between HTTP and WebSockets?** HTTP is request-and-answer: only the browser can start. A WebSocket stays open, so the server can push messages at any time.

**How does the server know someone left without saying goodbye?** A heartbeat: it pings every connection every 30 seconds and closes the ones that didn't answer the last ping.

**Does the counter track visitors?** No. It's the number of open connections, held in memory. Nothing is written to the database or linked to a person.

**What is exponential backoff?** Waiting twice as long after each failed reconnection, up to a maximum, so a struggling server isn't flooded.

**Why does production connect to Render directly?** Vercel's rewrites can't forward WebSocket connections, so the browser connects to Render, and the server checks the Origin header.
