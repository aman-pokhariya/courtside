// Online the game lives in a folder (…github.io/courtside/). An address like
// '/models/player.glb' works on your PC but is not found there.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { publicUrl } from '../src/game/publicUrl.js';

test('every file in public/ is loaded through publicUrl()', async () => {
  const entries = await readdir(new URL('../public/', import.meta.url), { withFileTypes: true });
  const folders = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  assert.ok(folders.includes('models') && folders.includes('venues'));
  const plainAddress = new RegExp(`['"\`(]/(${folders.join('|')})/`);

  const src = new URL('../src/', import.meta.url);
  const wrong = [];
  for (const file of await readdir(src, { recursive: true })) {
    if (!/\.(jsx?|mjs|css)$/.test(file)) continue;
    const name = file.replaceAll('\\', '/');
    const lines = (await readFile(new URL(name, src), 'utf8')).split('\n');
    lines.forEach((line, i) => { if (plainAddress.test(line)) wrong.push(`src/${name}:${i + 1}`); });
  }
  assert.deepEqual(wrong, [], 'use publicUrl() from src/game/publicUrl.js here');
});

test('publicUrl: the tests see the same addresses as the dev server', () => {
  assert.equal(publicUrl('models/player.glb'), '/models/player.glb');
});
