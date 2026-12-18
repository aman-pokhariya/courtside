// One WebSocket per browser tab for the live visitor counter (Part 17),
// shared by every component that shows the number.
//
// Vercel's rewrites can't forward WebSockets, so in production the browser
// connects straight to the Render server. On your laptop, Vite's dev proxy
// forwards /api/live to Express like any other /api request.
const RENDER_LIVE_URL = 'wss://aman-portfolio-api.onrender.com/api/live';

function liveUrl() {
  if (import.meta.env.VITE_LIVE_URL) return import.meta.env.VITE_LIVE_URL;
  if (import.meta.env.DEV) return `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/api/live`;
  return RENDER_LIVE_URL;
}

const listeners = new Set();
let socket = null;
let count = null; // null means "not connected", so the badge hides
let retryDelay = 2000;
let retryTimer = null;
let closeTimer = null;

function setCount(value) {
  count = value;
  listeners.forEach((listener) => listener());
}

function connect() {
  retryTimer = null;
  try {
    socket = new WebSocket(liveUrl());
  } catch {
    return;
  }
  socket.onopen = () => {
    retryDelay = 2000;
  };
  socket.onmessage = (event) => {
    try {
      const message = JSON.parse(event.data);
      if (message.type === 'count' && Number.isInteger(message.count)) setCount(message.count);
    } catch {
      // Ignore anything that isn't our JSON.
    }
  };
  socket.onclose = () => {
    socket = null;
    setCount(null);
    // A sleeping Render server takes about a minute to wake, so try again,
    // waiting twice as long each time (up to a minute) to stay polite.
    if (listeners.size > 0) {
      retryTimer = setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 60_000);
    }
  };
}

export function subscribeLive(listener) {
  listeners.add(listener);
  clearTimeout(closeTimer);
  if (!socket && !retryTimer) connect();
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    // Wait a moment before hanging up: React mounts components twice in
    // development, and a page change unmounts and remounts the badge.
    closeTimer = setTimeout(() => {
      if (listeners.size > 0) return;
      clearTimeout(retryTimer);
      retryTimer = null;
      socket?.close();
      socket = null;
    }, 2000);
  };
}

export const getLiveCount = () => count;
