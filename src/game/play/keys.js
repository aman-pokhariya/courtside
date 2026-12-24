// Smooth movement through a list of points in time: [[seconds, a, b, ...], ...].
// Before the first and after the last point nothing moves. Returns [a, b, ...].
export function sampleKeys(keys, time, out = []) {
  let i = 0;
  while (i < keys.length - 2 && time >= keys[i + 1][0]) i += 1;
  const before = keys[Math.max(0, i - 1)];
  const from = keys[i];
  const to = keys[i + 1];
  const after = keys[Math.min(keys.length - 1, i + 2)];
  const length = to[0] - from[0];
  const t = Math.max(0, Math.min(1, (time - from[0]) / length));
  const [t2, t3] = [t * t, t * t * t];
  for (let c = 1; c < from.length; c += 1) {
    // The slope at each point comes from its neighbours; none at the ends.
    const slopeFrom = before === from ? 0 : ((to[c] - before[c]) / (to[0] - before[0])) * length;
    const slopeTo = after === to ? 0 : ((after[c] - from[c]) / (after[0] - from[0])) * length;
    out[c - 1] = (2 * t3 - 3 * t2 + 1) * from[c] + (t3 - 2 * t2 + t) * slopeFrom + (3 * t2 - 2 * t3) * to[c] + (t3 - t2) * slopeTo;
  }
  return out;
}

// The same with straight lines (for clocks: they must never run backwards).
export function sampleLine(keys, time) {
  if (time <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i += 1) {
    const [t0, a] = keys[i - 1];
    const [t1, b] = keys[i];
    if (time < t1) return a + ((b - a) * (time - t0)) / (t1 - t0);
  }
  return keys.at(-1)[1];
}
