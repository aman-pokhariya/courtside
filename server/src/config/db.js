// Opens (and later closes) the single connection to MongoDB.
import mongoose from 'mongoose';
import { config } from './env.js';

let closing = false;
let wasConnected = false;

mongoose.connection.on('connected', () => {
  wasConnected = true;
});
mongoose.connection.on('disconnected', () => {
  // Only a connection that worked before can be "lost". A failed first attempt is reported by server.js.
  if (wasConnected && !closing && config.NODE_ENV !== 'test') {
    console.warn('[db] Lost the connection to MongoDB. Mongoose will keep retrying.');
  }
});
mongoose.connection.on('reconnected', () => console.log('[db] Reconnected to MongoDB'));

// The password sits between the first ":" after "//" and the last "@".
function passwordIn(uri) {
  const afterScheme = uri.split('://')[1] ?? '';
  const lastAt = afterScheme.lastIndexOf('@');
  if (lastAt === -1) return '';
  const userInfo = afterScheme.slice(0, lastAt);
  const colon = userInfo.indexOf(':');
  return colon === -1 ? '' : userInfo.slice(colon + 1);
}

export async function connectDB() {
  if (!config.MONGODB_URI) {
    console.warn('[db] MONGODB_URI is not set, so the API has no database yet. See guide Part 2.');
    return false;
  }

  // Catch the two most common copy-paste mistakes with a clear message.
  if (/[<>]/.test(config.MONGODB_URI)) {
    throw new Error(
      "MONGODB_URI still contains a placeholder like <db_password>. Replace it, including the < and >, with your database user's password.",
    );
  }
  if (/[@:/?#[\]]/.test(passwordIn(config.MONGODB_URI))) {
    throw new Error(
      'The password in MONGODB_URI contains a special character. Write @ as %40, # as %23, / as %2F, : as %3A and ? as %3F, or give the database user a password with only letters and numbers.',
    );
  }

  try {
    await mongoose.connect(config.MONGODB_URI, {
      dbName: config.DB_NAME,
      serverSelectionTimeoutMS: 10_000, // give up after 10 seconds instead of hanging forever
    });
  } catch (error) {
    if (/bad auth|authentication failed/i.test(error.message)) {
      throw new Error(
        'MongoDB rejected the username or password in MONGODB_URI. Use the database user from Atlas > Database Access (not your Atlas website login), and wait a minute after changing its password.',
        { cause: error },
      );
    }
    throw error;
  }
  if (config.NODE_ENV !== 'test') {
    console.log(`[db] Connected to MongoDB, database "${mongoose.connection.name}"`);
  }
  return true;
}

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

export async function disconnectDB() {
  closing = true;
  await mongoose.disconnect();
}
