// Plays the real animations in Node and looks at the clothes in motion: skin
// must stay under them. (See it for all legends and clips:
// node src/game/characters/dev/pokeCheck.mjs)
import assert from 'node:assert/strict';
import test from 'node:test';
import { findPokes } from '../src/game/characters/dev/pokeCheck.mjs';
import { getCharacter } from '../src/game/characters/roster.js';

// The widest thighs, sleeves on arm and knee, the shortest shorts.
for (const id of ['shaq', 'kobe', 'kyrie']) {
  test(`clothes: no skin shows through on ${id} while running and jumping`, async () => {
    const found = await findPokes(getCharacter(id), { names: ['run', 'sprint', 'jump'], seconds: 1, every: 9 });
    const parts = Map.groupBy(found, (f) => f.part);
    assert.ok(parts.has('shorts') && parts.has('socks'));
    for (const [part, moments] of parts) {
      const sum = (key) => moments.reduce((total, m) => total + m[key], 0);
      const share = sum('out') / sum('of');
      if (part === 'shorts') assert.ok(share < 0.01, `${part}: ${(share * 100).toFixed(1)}% of the covered skin sticks out`);
      // Tight parts may be off by a hair, in single points (in the fold of a bent knee).
      else assert.ok(moments.every((m) => m.deepest < 0.008 && m.out <= 4), `${part}: up to ${Math.max(...moments.map((m) => m.out))} points stick out, ${(Math.max(...moments.map((m) => m.deepest)) * 1000).toFixed(1)} mm`);
    }
  });
}
