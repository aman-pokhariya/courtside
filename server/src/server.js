// Starting point: connect to MongoDB, then start listening for requests.
import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { config } from './config/env.js';
import { attachLiveVisitors } from './realtime/liveVisitors.js';

async function start() {
  try {
    await connectDB();
  } catch (error) {
    console.error(`[db] Could not connect to MongoDB: ${error.message}`);
    if (config.isProd) process.exit(1); // Render restarts the service and tries again
    console.error('[db] Fix MONGODB_URI in server/.env, or Network Access in Atlas, then restart (guide Part 2).');
    console.error('[db] The API keeps running, but data routes will answer "database not connected".');
  }

  const app = createApp();
  const server = app.listen(config.PORT, () => {
    console.log(`[server] API running at http://localhost:${config.PORT}`);
  });

  // The live visitor counter shares the same server and port (Part 17).
  const live = attachLiveVisitors(server);

  // Close cleanly when Render (SIGTERM) or Ctrl+C (SIGINT) stops the server.
  const shutdown = (signal) => {
    console.log(`[server] ${signal} received, shutting down`);
    live.close();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start();
