// The live visitor counter (Part 17).
//
// Every open browser tab keeps one WebSocket connection to the server. A
// WebSocket is a phone line that stays open, so the server can push a message
// the moment something changes instead of waiting to be asked. Whenever
// someone arrives or leaves, the server tells everyone the new total.
//
// The count is the number of open connections, held in memory. Nothing is
// written to the database, and a connection carries no name, cookie or account.
import { WebSocketServer } from 'ws';
import { config } from '../config/env.js';

export const LIVE_PATH = '/api/live';

const MAX_CONNECTIONS = 500; // protects the free server from a flood of connections
const MAX_PER_IP = 8; // one person with a few tabs open is fine
const HEARTBEAT_MS = 30_000;

let wss = null;
const connectionsPerIp = new Map(); // in memory only, and an entry disappears when its last tab closes

// Number of people (open tabs) on the site right now.
export function liveVisitorCount() {
  return wss?.clients.size ?? 0;
}

// Render's proxy adds the real address to the end of X-Forwarded-For.
// Live connections go straight to Render, not through Vercel, so it's always the last entry.
function clientIp(req) {
  if (config.trustProxy > 0) {
    const last = String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim();
    if (last) return last;
  }
  return req.socket.remoteAddress ?? 'unknown';
}

// When ALLOWED_ORIGINS is set, only your own website may connect, so other
// sites can't inflate the number.
function originAllowed(origin) {
  return config.allowedOrigins.length === 0 || config.allowedOrigins.includes(origin);
}

function reject(socket, status, reason) {
  socket.end(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\n\r\n`);
}

// Waits a moment before telling everyone, so 20 people arriving at once cause one message, not 20.
let broadcastTimer = null;
function scheduleBroadcast() {
  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => {
    broadcastTimer = null;
    const message = JSON.stringify({ type: 'count', count: liveVisitorCount() });
    for (const client of wss?.clients ?? []) {
      if (client.readyState === client.OPEN) client.send(message);
    }
  }, 250);
}

// Connects the counter to the HTTP server that app.listen() created.
export function attachLiveVisitors(server) {
  // noServer: we decide ourselves which requests may become WebSockets (see "upgrade" below).
  wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });

  // A WebSocket starts as a normal HTTP request asking to "upgrade" the connection.
  server.on('upgrade', (req, socket, head) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname !== LIVE_PATH) return reject(socket, 404, 'Not Found');
    if (!originAllowed(req.headers.origin)) return reject(socket, 403, 'Forbidden');

    const ip = clientIp(req);
    if (liveVisitorCount() >= MAX_CONNECTIONS || (connectionsPerIp.get(ip) ?? 0) >= MAX_PER_IP) {
      return reject(socket, 503, 'Service Unavailable');
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      connectionsPerIp.set(ip, (connectionsPerIp.get(ip) ?? 0) + 1);
      ws.isAlive = true;
      ws.on('pong', () => {
        ws.isAlive = true;
      });
      ws.on('error', () => ws.terminate());
      ws.on('close', () => {
        const left = (connectionsPerIp.get(ip) ?? 1) - 1;
        if (left > 0) connectionsPerIp.set(ip, left);
        else connectionsPerIp.delete(ip);
        scheduleBroadcast();
      });

      // The newcomer gets the count straight away, everyone else shortly after.
      ws.send(JSON.stringify({ type: 'count', count: liveVisitorCount() }));
      scheduleBroadcast();
    });
  });

  // Heartbeat: every 30 seconds, ping each connection. One that didn't answer the
  // last ping belongs to a tab that vanished without saying goodbye (a phone
  // went into a tunnel, a laptop slept), so it's closed and the count drops.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, HEARTBEAT_MS);
  heartbeat.unref(); // don't keep the process alive just for this timer

  return {
    close() {
      clearInterval(heartbeat);
      clearTimeout(broadcastTimer);
      for (const ws of wss.clients) ws.terminate();
      wss.close();
    },
  };
}
