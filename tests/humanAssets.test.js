// The pictures of a legend (skin, hair) are thrown away some time after they left
// the screen, but never while somebody is about to wear them again.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

globalThis.fetch = async (url) => new Response(await readFile(new URL(`../public/${String(url).replace(/^.*?(?=models\/)/, '')}`, import.meta.url)));
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, isClosed: false, close() { this.isClosed = true; } });
const { loadHuman, retainHuman } = await import('../src/game/characters/human/humanAssets.js');

test('back to a legend you just looked at: the skin and the hair are still there', async () => {
  const { now } = performance;
  let later = 0;
  performance.now = () => now.call(performance) + later;
  const isGone = ({ textures }) => ['head', 'body', 'hair'].map((name) => textures[name].image.isClosed);
  try {
    // Like React: first the next one is asked for, then the last one leaves.
    let leave = () => {};
    const show = async (id) => {
      const files = await loadHuman(id);
      leave();
      leave = retainHuman(id);
      return files;
    };
    const first = {};
    for (const id of ['curry', 'jordan', 'kobe']) first[id] = await show(id);
    const again = await show('curry');
    assert.deepEqual(isGone(again), [false, false, false]);

    // The memory is still freed: 20 MB for each legend.
    later = 60000;
    for (const id of ['shaq', 'lebron', 'iverson']) await show(id);
    assert.deepEqual(isGone(first.jordan), [true, true, true]);
    assert.deepEqual(isGone(await loadHuman('iverson')), [false, false, false]);
  } finally {
    performance.now = now;
  }
});
