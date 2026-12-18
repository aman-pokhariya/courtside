import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { after, before, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';

const run = promisify(execFile);
const seedScript = fileURLToPath(new URL('../src/scripts/seedContent.js', import.meta.url));
let mongo;

before(async () => {
  mongo = await MongoMemoryServer.create({ binary: { version: '4.4.29' } });
  await mongoose.connect(mongo.getUri());
});

after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

function seed(dbName, ...args) {
  return run(process.execPath, [seedScript, ...args], {
    env: { ...process.env, NODE_ENV: 'test', MONGODB_URI: mongo.getUri(), DB_NAME: dbName },
    timeout: 15_000,
  });
}

it('seeds 11 GitHub repositories and the local demo into a new portfolio', async () => {
  const dbName = 'seed_fresh';
  const { stdout } = await seed(dbName);
  assert.match(stdout, /Seeded 1 profile, 12 projects/);

  const db = mongoose.connection.getClient().db(dbName);
  const projects = await db.collection('projects').find().sort({ order: 1 }).toArray();
  assert.equal(new Set(projects.map((project) => project.githubUrl).filter(Boolean)).size, 11);
  assert.equal(projects.find(({ slug }) => slug === 'moon-animation').liveUrl, '/demos/moon.html');
  assert.deepEqual(projects.slice(-2).map(({ slug, ballTier, ballPrice, published }) => ({ slug, ballTier, ballPrice, published })), [
    { slug: 'activities-webpage', ballTier: 1, ballPrice: 15, published: true },
    { slug: 'notifyme-buildday', ballTier: 1, ballPrice: 15, published: true },
  ]);
  assert.equal(await db.collection('profiles').countDocuments(), 1);
});

it('appends catalog projects to an existing portfolio and preserves edited records', async () => {
  const dbName = 'seed_existing';
  const db = mongoose.connection.getClient().db(dbName);
  const projects = db.collection('projects');
  const profiles = db.collection('profiles');
  const profile = { name: 'Custom name', openToWork: true };
  const timestamp = new Date('2025-01-01');
  const edits = [
    {
      slug: 'legacy-activity-title',
      title: 'Edited webpage',
      githubUrl: 'https://www.github.com/AMAN-POKHARIYA/activities.git/?tab=readme',
      order: 21,
      published: false,
      updatedAt: timestamp,
    },
    {
      slug: 'notifyme-buildday',
      title: 'My notification experiment',
      githubUrl: '',
      order: 15,
      published: false,
      updatedAt: timestamp,
    },
    {
      slug: 'unrelated-project',
      title: 'A manually created project',
      order: 30,
      published: true,
      updatedAt: timestamp,
    },
  ];
  await profiles.insertOne(profile);
  await projects.insertMany(edits);

  const { stdout } = await seed(dbName);
  assert.match(stdout, /Added 10 missing projects/);
  const all = await projects.find().sort({ order: 1 }).toArray();
  assert.equal(all.length, 13);
  assert.deepEqual(all.slice(3).map(({ order }) => order), Array.from({ length: 10 }, (_, index) => 31 + index));
  assert.deepEqual(await profiles.findOne(), profile);
  for (const edit of edits) assert.deepEqual(all.find(({ slug }) => slug === edit.slug), edit);

  const rerun = await seed(dbName);
  assert.match(rerun.stdout, /No changes needed/);
  assert.deepEqual(await projects.find().sort({ order: 1 }).toArray(), all);
});
