// The people in the stands: the file with their bodies and moves, who sits
// where, and what they decide to do.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bake, packDirection, packTurn, readPoint, unpackDirection, unpackTurn } from '../src/game/crowd/bake.js';
import { CrowdBrain } from '../src/game/crowd/brain.js';
import { intoBlocks, seatPeople, seededRandom } from '../src/game/crowd/people.js';
import { parsePack } from '../src/game/loading/pack.js';

const file = readFileSync(new URL('../public/models/humans/crowd.bin', import.meta.url));
const pack = parsePack(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const { meta, arrays } = pack;
const { texels } = bake(pack);
const HAND = 2; // see PARTS in scripts/humans/crowd/body.mjs
const SITTING = ['sit', 'lean', 'folded', 'talk', 'clap', 'ouch'];
const STANDING = ['stand', 'cheer', 'fist', 'clapUp', 'wave'];

// Every point of a body (without the last one, the middle of the hips).
const body = (kind, picture) => Array.from({ length: meta.points - 1 }, (_, i) => readPoint(texels, (kind * meta.frames + picture) * meta.points + i));
const pictures = (name) => Array.from({ length: meta.moves[name].frames }, (_, i) => meta.moves[name].from + i);
const eachKind = (check) => meta.kinds.forEach((kind, k) => check(k, `${kind.id ?? `person ${k}`}`));

test('turns and directions survive being packed', () => {
  const random = seededRandom(3);
  const back = [];
  for (let i = 0; i < 500; i += 1) {
    const q = [0, 0, 0, 0].map(() => random() * 2 - 1);
    const length = Math.hypot(...q);
    unpackTurn(packTurn(...q.map((v) => v / length)), back, 0);
    const same = Math.abs(q.reduce((sum, v, k) => sum + (v / length) * back[k], 0)); // q and -q are the same turn
    assert.ok(same > 0.99999, `turn ${q}: ${same}`);
    const d = q.slice(0, 3);
    const long = Math.hypot(...d);
    unpackDirection(packDirection(...d), back, 0);
    assert.ok(d.reduce((sum, v, k) => sum + (v / long) * back[k], 0) > 0.999, `direction ${d}`);
  }
});

test('everybody sits on their seat with their feet on the floor', () => {
  eachKind((k, name) => {
    const dangling = meta.kinds[k].age < 15 ? 0.08 : 0; // children's legs are too short
    for (const move of SITTING) {
      for (const picture of [pictures(move)[0], pictures(move).at(-1)]) {
        const points = body(k, picture);
        const lowest = Math.min(...points.map(([, y]) => y));
        assert.ok(lowest > -0.5 && lowest < -0.4 + dangling, `${name}, ${move}: the soles are at ${lowest.toFixed(2)} m, the floor is at -0.45`);
        const seat = Math.min(...points.filter(([x, , z]) => Math.abs(x) < 0.12 && z > -0.1 && z < 0.12).map(([, y]) => y));
        assert.ok(Math.abs(seat) < 0.06, `${name}, ${move}: ${seat.toFixed(2)} m above the seat`);
      }
    }
  });
});

test('standing people stand', () => {
  eachKind((k, name) => {
    for (const move of STANDING) {
      const [low, high] = body(k, pictures(move)[0]).reduce(([a, b], [, y]) => [Math.min(a, y), Math.max(b, y)], [9, -9]);
      assert.ok(low > -0.52 && low < -0.3, `${name}, ${move}: the soles are at ${low.toFixed(2)}`);
      assert.ok(high - low > 1.35, `${name}, ${move}: only ${(high - low).toFixed(2)} m tall`);
    }
  });
});

test('hands meet when people clap, and open again', () => {
  const hands = [...arrays.part].flatMap((part, i) => (part === HAND ? [i] : []));
  const [left, right] = [1, -1].map((side) => hands.filter((i) => Math.sign(arrays.rest[i * 3]) === side));
  assert.deepEqual([left.length, right.length], [20, 20]);
  eachKind((k, name) => {
    for (const move of ['clap', 'clapUp']) {
      const gaps = pictures(move).map((picture) => {
        const points = body(k, picture);
        return Math.min(...left.map((a) => Math.min(...right.map((b) => Math.hypot(...points[a].map((v, i) => v - points[b][i]))))));
      });
      assert.ok(Math.min(...gaps) < 0.04, `${name}, ${move}: the hands stay ${Math.min(...gaps).toFixed(2)} m apart`);
      assert.ok(Math.max(...gaps) > 0.12, `${name}, ${move}: the hands only open ${Math.max(...gaps).toFixed(2)} m`);
    }
  });
});

test('moves have no sudden jumps, also where they start again', () => {
  for (const [name, { loop, fps }] of Object.entries(meta.moves)) {
    const list = pictures(name);
    const pairs = list.slice(1).map((picture, i) => [list[i], picture]);
    if (loop) pairs.push([list.at(-1), list[0]]);
    for (const [a, b] of pairs) {
      const [one, two] = [body(3, a), body(3, b)];
      const furthest = Math.max(...one.map((p, i) => Math.hypot(...p.map((v, c) => v - two[i][c]))));
      assert.ok(furthest * fps < 7, `${name}: something moves at ${(furthest * fps).toFixed(1)} m/s from picture ${a} to ${b}`);
    }
  }
});

const SEATS = Array.from({ length: 400 }, (_, i) => ({ position: [(i % 40) * 0.72, Math.floor(i / 40) * 0.5, -Math.floor(i / 40)] }));
const seat = (options = {}) => seatPeople({ seats: SEATS, density: 0.9, seed: 4, kinds: meta.kinds, outfits: meta.outfits, team: ['#16294d', '#c9a227'], ...options });

test('the same seed always seats the same people, and no two neighbours are twins', () => {
  const people = seat();
  assert.deepEqual(people, seat());
  assert.notDeepEqual(people, seat({ seed: 5 }));
  assert.ok(people.length > 330 && people.length < 390, `${people.length} of 400 seats`);
  people.slice(2).forEach((person, i) => assert.ok(person.kind !== people[i].kind && person.kind !== people[i + 1].kind));
  assert.equal(new Set(people.map(({ kind }) => kind)).size, meta.kinds.length);
  for (const { kind, outfit, position } of people) {
    assert.ok(meta.kinds[kind] && outfit >= 0 && outfit < meta.outfits);
    assert.ok(position.every(Number.isFinite));
  }
});

test('blocks of neighbours contain everybody once', () => {
  const people = seat();
  const blocks = intoBlocks(people, 64);
  assert.deepEqual(new Set(blocks.flat()), new Set(people));
  assert.equal(blocks.flat().length, people.length);
  for (const block of blocks) assert.ok(block.length > 40 && block.length < 90, `a block of ${block.length}`);
});

const STEP = 1 / 30;
function newBrain() {
  const people = seat();
  const brain = new CrowdBrain({ people, moves: meta.moves, random: seededRandom(8) });
  const run = (seconds, pulse = {}) => { for (let t = 0; t < seconds; t += STEP) brain.update(STEP, pulse); };
  const standing = () => people.filter((_, i) => brain.isStanding(i)).length / people.length;
  return { brain, people, run, standing };
}

test('people get up and sit down again, nobody just appears on their feet', () => {
  const { brain, people } = newBrain();
  const random = seededRandom(12);
  let before = [...brain.doing];
  let changes = 0;
  let cheer = 0;
  for (let t = 0; t < 90; t += STEP) {
    cheer = random() < 0.004 ? 0.4 + random() * 0.6 : Math.max(0, cheer - STEP * 0.45);
    for (const i of brain.update(STEP, { cheer, groan: random() < 0.002 ? 0.5 : 0, hype: 0.35 + random() * 0.6 })) {
      const [was, is] = [before[i], brain.doing[i]];
      if (is === 'up') assert.ok(SITTING.includes(was) || was === 'down', `${was} -> up`);
      if (STANDING.includes(is)) assert.ok(was === 'up' || STANDING.includes(was), `${was} -> ${is}`);
      if (is === 'down') assert.ok(STANDING.includes(was), `${was} -> down`);
      if (SITTING.includes(is)) assert.ok(SITTING.includes(was) || was === 'down', `${was} -> ${is}`);
      const { from, frames, loop } = meta.moves[is];
      assert.deepEqual([...brain.now.subarray(i * 4, i * 4 + 2)], [from, loop ? frames : -frames]);
      changes += 1;
    }
    before = [...brain.doing];
  }
  assert.ok(changes > people.length * 5, `only ${changes} decisions`);
});

test('a dunk lifts most people off their seats, and then they sit down again', () => {
  const { run, standing } = newBrain();
  run(5);
  assert.equal(standing(), 0);
  run(STEP, { cheer: 1 });
  run(1.8, { cheer: 0.9 });
  assert.ok(standing() > 0.7, `${Math.round(standing() * 100)}% stand`);
  run(15);
  assert.equal(standing(), 0);
});

test('an ordinary basket gets applause, not a jumping crowd', () => {
  const { brain, people, run, standing } = newBrain();
  run(5);
  run(STEP, { cheer: 0.6 });
  run(1.2, { cheer: 0.5 });
  const clapping = brain.doing.filter((name) => name === 'clap').length / people.length;
  assert.ok(clapping > 0.2, `${Math.round(clapping * 100)}% clap`);
  assert.ok(standing() < 0.4, `${Math.round(standing() * 100)}% stand`);
});
