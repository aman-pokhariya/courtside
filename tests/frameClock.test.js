// Every frame, react-three-fiber asks its clock how much time has passed and
// hands that to useFrame as `delta`. Calling clock.getElapsedTime() or
// clock.getDelta() in between resets the clock, so the next delta is too
// short and the whole game (shot meter, timers, ball) runs in slow motion:
// 24% too slow on a laptop. Read clock.elapsedTime instead.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';

test('nothing resets the shared frame clock', async () => {
  const src = new URL('../src/', import.meta.url);
  const files = (await readdir(src, { recursive: true })).filter((name) => /\.jsx?$/.test(name));
  assert.ok(files.length > 50, 'the source files were found');
  for (const name of files) {
    const code = await readFile(new URL(name.replaceAll('\\', '/'), src), 'utf8');
    assert.doesNotMatch(code, /\.(getElapsedTime|getDelta)\(/, `${name} resets the frame clock: use clock.elapsedTime`);
  }
});
