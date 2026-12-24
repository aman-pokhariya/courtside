// The menus download a venue's pictures early, from the list in
// src/game/venues/pictures.js. A picture that is missing there would load late,
// and a picture that nobody uses would only make the game bigger.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { BALL_PICTURES, VENUE_PICTURES } from '../src/game/venues/pictures.js';
import { VENUES } from '../src/game/venues/registry.js';

const filesOf = (name) => (name.endsWith('/sky') ? [`${name}.webp`, `${name}-glow.webp`] : [`${name}.${name.endsWith('_nor') ? 'avif' : 'webp'}`]);

test('the picture list and the files in public/venues are the same', async () => {
  const folder = new URL('../public/venues/', import.meta.url);
  const files = (await readdir(folder, { recursive: true })).map((file) => file.replaceAll('\\', '/')).filter((file) => /\.\w+$/.test(file) && !/thumb\.jpg$|\.md$/.test(file));
  const listed = new Set([BALL_PICTURES, ...Object.values(VENUE_PICTURES)].flat().flatMap(filesOf));
  assert.deepEqual([...listed].sort(), files.sort());
});

test('every venue asks for exactly the pictures in its list', async () => {
  assert.deepEqual(Object.keys(VENUE_PICTURES).sort(), VENUES.map(({ id }) => id).sort());
  for (const { id } of VENUES) {
    const folder = new URL(`../src/game/venues/${id}/`, import.meta.url);
    const code = (await Promise.all((await readdir(folder)).filter((file) => file.endsWith('.jsx')).map((file) => readFile(new URL(file, folder), 'utf8')))).join('\n');
    const names = VENUE_PICTURES[id];
    const used = [...code.matchAll(/['"]((?:\w+)\/(?:sky|skyline|\w+_(?:diff|nor|rough|alpha)))['"]/g)].map(([, name]) => name);
    const wood = names.filter((name) => name.includes('/wood_')); // HardwoodFloor.jsx puts these names together
    assert.deepEqual([...new Set([...used, ...wood])].sort(), [...names].sort(), id);
  }
});
