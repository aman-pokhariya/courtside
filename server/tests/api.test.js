// Automated checks for the API. Run them with:  npm test
//
// They start a throwaway MongoDB in memory, so your real Atlas data is never touched.
// The first run downloads that MongoDB program once (about 280 MB) and caches it
// in your user folder under .cache/mongodb-binaries.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';
import request from 'supertest';

// Settings for the test run. They must be set before the app's code is imported.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-definitely-long-enough-123';
for (const key of ['RESEND_API_KEY', 'CONTACT_TO_EMAIL', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'ANTHROPIC_API_KEY', 'GITHUB_TOKEN', 'GITHUB_USERNAME']) {
  delete process.env[key];
}

// MongoDB 4.4 is the oldest version the driver supports and the smallest Windows download.
// Every query this app makes works the same on it as on Atlas.
const TEST_MONGODB_VERSION = '4.4.29';

const ADMIN = { email: 'admin@example.com', password: 'correct-horse-battery' };

let mongo;
let app;
let disconnectDB;

before(async () => {
  mongo = await MongoMemoryServer.create({ binary: { version: TEST_MONGODB_VERSION } });
  process.env.MONGODB_URI = mongo.getUri();

  const db = await import('../src/config/db.js');
  await db.connectDB();
  disconnectDB = db.disconnectDB;

  const { createApp } = await import('../src/app.js');
  app = createApp();

  const { Admin } = await import('../src/models/Admin.js');
  await Admin.create({ email: ADMIN.email, passwordHash: await bcrypt.hash(ADMIN.password, 4) });
});

after(async () => {
  await disconnectDB?.();
  await mongo?.stop();
});

// A supertest "agent" remembers cookies between requests, like a browser.
async function loggedInAgent() {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send(ADMIN);
  assert.equal(res.status, 200);
  return agent;
}

const fieldsWithErrors = (res) => res.body.errors.map((error) => error.field);

describe('health and public data', () => {
  it('reports that the API and database are up', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.database, 'connected');
  });

  it('returns an empty portfolio before any content exists', async () => {
    const res = await request(app).get('/api/public/portfolio');
    assert.equal(res.status, 200);
    assert.equal(res.body.profile, null);
    assert.deepEqual(res.body.projects, []);
    assert.match(res.headers['cdn-cache-control'], /max-age=60/);
  });

  it('skips the CDN copy when ?fresh is used', async () => {
    const res = await request(app).get('/api/public/portfolio?fresh=123');
    assert.equal(res.headers['cdn-cache-control'], 'no-store');
  });

  it('hides the AI chat until its key is set', async () => {
    const portfolio = await request(app).get('/api/public/portfolio');
    assert.equal(portfolio.body.features.chat, false);
    const res = await request(app).post('/api/public/chat').send({ messages: [{ role: 'user', content: 'Hello?' }] });
    assert.equal(res.status, 503);
  });

  it('answers 404 for unknown routes', async () => {
    const res = await request(app).get('/api/public/nothing-here');
    assert.equal(res.status, 404);
  });
});

describe('the admin lock', () => {
  it('rejects every admin request without a login cookie', async () => {
    const attempts = [
      request(app).get('/api/admin/projects'),
      request(app).post('/api/admin/projects').send({ title: 'Hack', summary: 'Hack' }),
      request(app).put('/api/admin/profile').send({ name: 'Hacker' }),
      request(app).delete('/api/admin/skills/64b7f0c2a1b2c3d4e5f60718'),
    ];
    for (const res of await Promise.all(attempts)) assert.equal(res.status, 401);
  });

  it('rejects a token signed with the wrong secret', async () => {
    const forged = jwt.sign({ sub: '64b7f0c2a1b2c3d4e5f60718' }, 'a-secret-the-attacker-guessed');
    const res = await request(app).get('/api/admin/projects').set('Cookie', `portfolio_session=${forged}`);
    assert.equal(res.status, 401);
  });

  it('has no sign-up route', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'new@example.com', password: 'whatever123' });
    assert.equal(res.status, 404);
  });
});

describe('login', () => {
  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrongPassword = await request(app).post('/api/auth/login').send({ email: ADMIN.email, password: 'nope-nope-nope' });
    const unknownEmail = await request(app).post('/api/auth/login').send({ email: 'stranger@example.com', password: 'nope-nope-nope' });
    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.equal(wrongPassword.body.message, unknownEmail.body.message);
  });

  it('validates the login form', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email', password: '' });
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsWithErrors(res).sort(), ['email', 'password']);
  });

  it('sets an httpOnly, SameSite=Strict cookie and remembers the login', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email: ' ADMIN@example.com ', password: ADMIN.password });
    assert.equal(res.status, 200);
    const cookie = res.headers['set-cookie'].join(';');
    assert.match(cookie, /portfolio_session=/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);

    const me = await agent.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.admin.email, ADMIN.email);
  });
});

describe('managing content', () => {
  it('validates projects and blocks javascript: links', async () => {
    const agent = await loggedInAgent();
    const res = await agent.post('/api/admin/projects').send({ title: '', summary: '', liveUrl: 'javascript:alert(1)' });
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsWithErrors(res).sort(), ['liveUrl', 'summary', 'title']);
  });

  it('creates projects with unique URL slugs', async () => {
    const agent = await loggedInAgent();
    const first = await agent.post('/api/admin/projects').send({ title: 'My Cool Project!', summary: 'First one' });
    const second = await agent.post('/api/admin/projects').send({ title: 'My Cool Project!', summary: 'Second one' });
    assert.equal(first.status, 201);
    assert.equal(first.body.slug, 'my-cool-project');
    assert.equal(second.body.slug, 'my-cool-project-2');
  });

  it('hides unpublished projects from visitors', async () => {
    const agent = await loggedInAgent();
    const hidden = await agent.post('/api/admin/projects').send({ title: 'Secret Draft', summary: 'Not ready', published: false });
    assert.equal(hidden.status, 201);

    const portfolio = await request(app).get('/api/public/portfolio');
    assert.ok(!portfolio.body.projects.some((project) => project.slug === 'secret-draft'));
    assert.equal((await request(app).get('/api/public/projects/secret-draft')).status, 404);

    const adminList = await agent.get('/api/admin/projects');
    assert.ok(adminList.body.some((project) => project.slug === 'secret-draft'));
  });

  it('updates and deletes a project', async () => {
    const agent = await loggedInAgent();
    const created = await agent.post('/api/admin/projects').send({ title: 'Temp', summary: 'Temporary' });
    const id = created.body._id;

    const updated = await agent.put(`/api/admin/projects/${id}`).send({ ...created.body, summary: 'Changed', techStack: ['React'] });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.summary, 'Changed');
    assert.deepEqual(updated.body.techStack, ['React']);

    assert.equal((await agent.delete(`/api/admin/projects/${id}`)).status, 204);
    assert.equal((await agent.get(`/api/admin/projects/${id}`)).status, 404);
    assert.equal((await agent.get('/api/admin/projects/not-a-real-id')).status, 400);
  });

  it('stores and validates basketball tier metadata on projects', async () => {
    const agent = await loggedInAgent();
    const invalid = await agent.post('/api/admin/projects').send({
      title: 'Bad Tier',
      summary: 'Out of range',
      ballTier: 7,
    });
    assert.equal(invalid.status, 400);
    assert.deepEqual(fieldsWithErrors(invalid), ['ballTier']);

    const created = await agent.post('/api/admin/projects').send({
      title: 'Gold Ball Build',
      summary: 'Flagship build',
      ballTier: 5,
      ballPrice: 500,
      ballLabel: 'MVP Gold',
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.ballTier, 5);
    assert.equal(created.body.ballPrice, 500);
    assert.equal(created.body.ballLabel, 'MVP Gold');

    const portfolio = await request(app).get('/api/public/portfolio');
    const saved = portfolio.body.projects.find((p) => p._id === created.body._id);
    assert.equal(saved.ballTier, 5);
    assert.equal(saved.ballPrice, 500);
    assert.equal(saved.ballLabel, 'MVP Gold');
  });

  it('saves the profile and shows it to visitors', async () => {
    const agent = await loggedInAgent();
    const res = await agent.put('/api/admin/profile').send({ name: 'Aman Pokhariya', roles: ['Developer'], socials: { github: 'https://github.com/aman-pokhariya' } });
    assert.equal(res.status, 200);

    const portfolio = await request(app).get('/api/public/portfolio');
    assert.equal(portfolio.body.profile.name, 'Aman Pokhariya');
    assert.equal(portfolio.body.profile.socials.github, 'https://github.com/aman-pokhariya');
  });

  it('checks that an end date comes after the start date', async () => {
    const agent = await loggedInAgent();
    const res = await agent.post('/api/admin/experiences').send({ role: 'Intern', organization: 'Acme', startDate: '2024-06', endDate: '2024-01' });
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsWithErrors(res), ['endDate']);
  });

  it('removes fields that are not in the schema', async () => {
    const agent = await loggedInAgent();
    const res = await agent.post('/api/admin/skills').send({ name: 'Go', category: 'Languages', isAdmin: true });
    assert.equal(res.status, 201);
    assert.equal(res.body.isAdmin, undefined);
  });

  it('returns dashboard stats and setup status', async () => {
    const agent = await loggedInAgent();
    const res = await agent.get('/api/admin/stats');
    assert.equal(res.status, 200);
    assert.equal(res.body.counts.hiddenProjects, 1);
    assert.equal(res.body.setup.uploads, false);
  });

  it('explains that uploads need Cloudinary keys', async () => {
    const agent = await loggedInAgent();
    const res = await agent.post('/api/admin/upload');
    assert.equal(res.status, 503);
    assert.match(res.body.message, /Cloudinary/);
  });
});

describe('contact form', () => {
  it('accepts a message without storing anything', async () => {
    const collectionsBefore = (await mongoose.connection.db.listCollections().toArray()).length;
    const res = await request(app).post('/api/public/contact').send({ name: 'Visitor', email: 'visitor@example.com', message: 'Hello, I liked your projects!' });
    const collectionsAfter = (await mongoose.connection.db.listCollections().toArray()).length;
    assert.equal(res.status, 200);
    assert.equal(collectionsAfter, collectionsBefore);
  });

  it('quietly ignores bots that fill in the hidden field', async () => {
    const res = await request(app).post('/api/public/contact').send({ name: 'Bot', email: 'bot@example.com', message: 'Buy cheap stuff now!!!', website: 'http://spam.example' });
    assert.equal(res.status, 200);
  });

  it('rejects bad input', async () => {
    const res = await request(app).post('/api/public/contact').send({ name: '', email: 'nope', message: 'hi' });
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsWithErrors(res).sort(), ['email', 'message', 'name']);
  });
});

describe('logout and rate limiting', () => {
  it('logs out by clearing the cookie', async () => {
    const agent = await loggedInAgent();
    assert.equal((await agent.post('/api/auth/logout')).status, 200);
    assert.equal((await agent.get('/api/auth/me')).status, 401);
  });

  it('blocks login after 5 failed attempts', async () => {
    // Earlier tests already failed 3 times from this address, so the limit is hit soon.
    let last;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      last = await request(app).post('/api/auth/login').send({ email: ADMIN.email, password: 'still-wrong-password' });
    }
    assert.equal(last.status, 429);
    assert.match(last.body.message, /Too many failed login attempts/);
  });
});
