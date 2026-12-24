// What the crowd does. Every move is a function of its progress p (0..1) that
// returns a pose for puppet.mjs. Moves that repeat end where they began.
//
// Hands are placed from the middle of the shoulders, in arm lengths: x to the
// outside, y up, z to the front (the shoulders are about 0.33 to the side).
const TAU = Math.PI * 2;
const wave = (p, times = 1, shift = 0) => Math.sin(TAU * (p * times + shift));
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (t) => { const c = clamp01(t); return c * c * (3 - 2 * c); };
const lerp = (a, b, t) => a + (b - a) * t;

const HAND = { at: [0.4, -0.9, 0.1], elbow: [0.5, -0.4, -0.8], palm: [-1, 0, 0], fingers: [0, -1, 0.2], raise: 0, follow: 0, thigh: 0, along: 0.72, aside: 0, inward: -0.35, foot: [0.12, 0.36, 0], knee: 0.25, toes: 9, tiptoe: 0 };
const POSE = { stand: 0, hips: [0, 0, 0], torso: [0, 0, 0, 0], neck: 0, head: 0, yaw: 0, headYaw: 0, roll: 0, headRoll: 0 };
const full = ({ left, right, both, ...rest }) => ({ ...POSE, ...rest, left: { ...HAND, ...both, ...left }, right: { ...HAND, ...both, ...right } });

// Something between two poses.
export function between(a, b, t) {
  if (Array.isArray(a)) return a.map((v, i) => lerp(v, b[i] ?? 0, t));
  if (typeof a === 'number') return lerp(a, b, t);
  return Object.fromEntries(Object.keys(a).map((key) => [key, between(a[key], b[key], t)]));
}
// Goes through a list of [moment, pose].
const through = (p, list) => {
  let i = 0;
  while (i < list.length - 2 && p > list[i + 1][0]) i += 1;
  const [[t0, a], [t1, b]] = [list[i], list[i + 1]];
  return between(a, b, ease((p - t0) / (t1 - t0)));
};

// Small habits: men sit with their knees further apart, everybody rests their
// hands in their own way.
const habits = ({ woman, child, nr }) => ({
  apart: child ? 0.09 : woman ? 0.075 : 0.15 + (nr % 3) * 0.02,
  knee: child ? 0.12 : woman ? 0.02 : 0.32,
  near: 0.33 + (nr % 4) * 0.025,
});

function sitting(person, lean = 0) {
  const { apart, knee, near } = habits(person);
  const lap = person.nr % 3 === 1;
  const legs = { foot: [apart, near, 0], knee, toes: person.woman ? 4 : 12 };
  const rest = { thigh: 1, along: lap ? 0.42 : 0.7, aside: lap ? -0.055 : 0, inward: lap ? -0.95 : -0.3, elbow: [0.8, -0.5, -0.4] };
  return full({
    torso: [lerp(-15, 10, lean), lerp(-11, 24, lean), lerp(-3, 34, lean), lerp(6, 40, lean)], neck: lerp(8, 24, lean), head: lerp(4, 7, lean),
    both: { ...legs, ...rest }, right: person.nr % 4 === 2 ? { along: 0.5, inward: -0.6 } : {},
  });
}
const standing = (person, extra = {}) => full({
  stand: 1, torso: [1, 0, -1, -2], neck: 2, head: 3,
  both: { foot: [person.woman ? 0.085 : 0.12, 0.33, 0], knee: 0.1, toes: 11 }, ...extra,
});
const add = (pose, change) => {
  const out = structuredClone(pose);
  for (const [key, value] of Object.entries(change)) {
    if (key === 'left' || key === 'right') out[key] = { ...out[key], ...value };
    else if (key === 'both') { out.left = { ...out.left, ...value }; out.right = { ...out.right, ...value }; }
    else if (Array.isArray(value)) out[key] = out[key].map((v, i) => v + value[i]);
    else out[key] += value;
  }
  return out;
};
// Breathing and looking around.
const alive = (pose, p, person, look = 1) => {
  const s = person.nr * 0.13;
  return add(pose, {
    torso: [0, 0.4 * wave(p, 2), 0.9 * wave(p, 2), 1.3 * wave(p, 2)],
    headYaw: look * (13 * wave(p, 1, s) + 6 * wave(p, 2, s * 2)), head: 3 * wave(p, 1, s + 0.3), yaw: look * 3 * wave(p, 1, s - 0.05), roll: 1.6 * wave(p, 1, s + 0.45), headRoll: 2.4 * wave(p, 1, s + 0.6),
  });
};

const clapping = (open, y, z) => ({ at: [0.055 + 0.24 * open, y - 0.02 * open, z - 0.05 * open], elbow: [0.75, -0.8, -0.2], palm: [-1, 0, 0.12 * open], fingers: [-0.12 + 0.3 * open, 0.62, 0.78], thigh: 0 });
const ARMS_UP = { at: [0.36, 0.86, 0.1], elbow: [1, 0.1, -0.35], palm: [-0.35, 0, 1], fingers: [0.12, 1, 0.1], raise: 20, thigh: 0 };
const FOLDED = { left: { at: [-0.17, -0.42, 0.52], elbow: [0.9, -0.55, 0.05], palm: [0, -0.1, -1], fingers: [-1, 0.2, -0.1], thigh: 0 }, right: { at: [-0.12, -0.53, 0.46], elbow: [0.9, -0.55, 0], palm: [0, -0.1, -1], fingers: [-1, 0.05, -0.1], thigh: 0 } };

// frames: how many pictures of the move are stored; fps: how fast they play.
export const MOVES = [
  // ---- in the seat
  { name: 'sit', frames: 8, fps: 1.4, loop: true, pose: (p, who) => alive(sitting(who), p, who) },
  { name: 'lean', frames: 8, fps: 1.4, loop: true, pose: (p, who) => alive(add(sitting(who, 1), { both: { thigh: 1, along: who.child ? 0.8 : 1.0, aside: who.woman || who.child ? -0.06 : -0.14, inward: -0.75, elbow: [0.9, -0.35, 0], knee: who.woman ? 0.05 : 0.38 } }), p, who) },
  { name: 'folded', frames: 8, fps: 1.3, loop: true, pose: (p, who) => alive(add(sitting(who), FOLDED), p, who) },
  { name: 'talk', frames: 12, fps: 3, loop: true, pose: (p, who) => {
    const side = who.nr % 2 ? 1 : -1; // to which neighbour
    const [free, still] = side > 0 ? ['right', 'left'] : ['left', 'right'];
    return add(sitting(who), {
      yaw: side * (20 + 3 * wave(p)), headYaw: side * (32 + 5 * wave(p, 2)), head: 3 * wave(p, 3), headRoll: 5 * wave(p, 1, 0.2), torso: [2, 5, 5, 4 + 2 * wave(p, 2)],
      [free]: { thigh: 0, at: [0.34 + 0.1 * wave(p, 2), -0.4 + 0.1 * wave(p, 3), 0.6 + 0.06 * wave(p, 1)], elbow: [0.6, -0.9, -0.2], palm: [-0.5, 0.5 + 0.5 * wave(p, 2, 0.1), 0.2], fingers: [0.1, 0.35, 1] }, [still]: {},
    });
  } },
  { name: 'clap', frames: 6, fps: 13, loop: true, pose: (p, who) => {
    const open = (1 - Math.cos(TAU * p)) / 2;
    return add(sitting(who, 0.18), { both: clapping(open, -0.34, 0.6), torso: [0, 0, 0, 1.5 * open], head: -4 });
  } },
  { name: 'ouch', frames: 6, fps: 1.8, loop: true, pose: (p, who) => add(sitting(who, 0.35), { // hands on the head: so close!
    both: { thigh: 0, at: [0.15, 0.47, 0.17], elbow: [1, 0.05, 0.25], palm: [-0.5, -1, 0], fingers: [-0.55, 0.35, -0.6], raise: 14 }, headYaw: 9 * wave(p), head: 12 + 4 * wave(p, 1, 0.25), roll: 2 * wave(p),
  }) },
  // ---- getting up and sitting down again
  { name: 'up', frames: 9, fps: 12, pose: (p, who) => through(p, [
    [0, sitting(who)],
    [0.3, add(sitting(who, 0.9), { stand: 0.06, both: { along: 0.85, inward: -0.2 } })],
    [0.72, standing(who, { stand: 0.82, torso: [18, 16, 12, 8], neck: 0, head: -6, both: { at: [0.42, -0.35, 0.5], elbow: [0.9, -0.6, -0.4], palm: [-0.6, 0, 0.5], fingers: [0, 0.6, 0.8], foot: [0.12, 0.33, 0] } })],
    [1, standing(who, { head: -5, neck: -3, both: { ...ARMS_UP, at: [0.42, 0.45, 0.3], raise: 10, foot: [0.12, 0.33, 0] } })],
  ]) },
  { name: 'down', frames: 9, fps: 9, pose: (p, who) => through(p, [
    [0, standing(who)],
    [0.35, standing(who, { stand: 0.8, torso: [20, 18, 14, 10], neck: 4, head: 4, both: { at: [0.42, -0.72, 0.45], fingers: [0, -0.5, 0.8], foot: [0.12, 0.33, 0] } })],
    [0.75, add(sitting(who, 0.75), { stand: 0.04, both: { along: 0.6 } })],
    [1, sitting(who)],
  ]) },
  // ---- on their feet
  { name: 'stand', frames: 8, fps: 1.6, loop: true, pose: (p, who) => {
    const pose = who.nr % 3 === 0
      ? standing(who, { both: { at: [0.46, -0.66, 0.02], elbow: [1, 0, -0.45], palm: [-0.8, -0.2, 0.5], fingers: [-0.7, -0.6, 0.4] } }) // hands on the hips
      : who.nr % 3 === 1 ? standing(who, FOLDED) : standing(who, { both: { at: [0.4, -0.94, 0.12] } });
    return alive(add(pose, { hips: [0.025 * wave(p), 0, 0] }), p, who, 0.8);
  } },
  { name: 'cheer', frames: 10, fps: 12, loop: true, pose: (p, who) => {
    const air = clamp01((p - 0.2) / 0.5);
    const height = air > 0 && air < 1 ? 4 * air * (1 - air) * (who.old ? 0.03 : who.child ? 0.2 : 0.15) : 0;
    const low = Math.max(0, Math.cos(TAU * (p + 0.03))) * (who.old ? 0.025 : 0.075);
    return standing(who, {
      hips: [0, height - low, 0.01], torso: [3 + low * 60, 2, -4, -8], neck: -8, head: -10, yaw: 5 * wave(p), roll: 2 * wave(p),
      both: { ...ARMS_UP, at: [0.34 + 0.05 * wave(p, 1, 0.1), 0.82 + 0.1 * wave(p, 1, -0.1), 0.12], foot: [0.12, 0.33, height * 0.85], tiptoe: who.old ? 0.2 : clamp01(height * 14), knee: 0.2 },
    });
  } },
  { name: 'fist', frames: 8, fps: 10, loop: true, pose: (p, who) => {
    const up = 0.5 + 0.5 * wave(p);
    const strong = who.nr % 2 ? 'left' : 'right';
    return standing(who, {
      hips: [0, -0.035 + 0.035 * up, 0], torso: [4, 4, 2, 2 - 6 * up], head: -8, neck: -4, yaw: (strong === 'left' ? 8 : -8) * up,
      both: { at: [0.42, -0.5, 0.35], elbow: [0.9, -0.5, -0.5], palm: [-1, 0, 0.2], fingers: [0, 0.5, 1], foot: [0.13, 0.33, 0] },
      [strong]: { at: [0.42, lerp(0.05, 0.84, up), lerp(0.42, 0.14, up)], elbow: [1, -0.2, -0.3], palm: [-0.6, 0, 0.8], fingers: [0, 1, 0.15], raise: 18 * up, foot: [0.13, 0.33, 0] },
    });
  } },
  { name: 'clapUp', frames: 6, fps: 13, loop: true, pose: (p, who) => {
    const open = (1 - Math.cos(TAU * p)) / 2;
    const high = who.nr % 3 === 0 ? 0.62 : -0.12; // some clap above their heads
    return standing(who, { head: -5, torso: [2, 1, 0, 1.5 * open], both: { ...clapping(open, high, high > 0 ? 0.34 : 0.6), raise: high > 0 ? 14 : 0, foot: [who.woman ? 0.085 : 0.12, 0.33, 0] } });
  } },
  { name: 'wave', frames: 8, fps: 8, loop: true, pose: (p, who) => {
    const side = who.nr % 2 ? 'left' : 'right';
    return standing(who, {
      hips: [0.02 * wave(p), 0, 0], roll: 4 * wave(p), head: -6, neck: -4,
      both: { at: [0.42, -0.85, 0.2], foot: [0.12, 0.33, 0] },
      [side]: { ...ARMS_UP, at: [0.3 + 0.26 * wave(p), 0.88 - 0.05 * Math.abs(wave(p)), 0.12], fingers: [0.55 * wave(p, 1, -0.12), 1, 0.1], palm: [0, 0, 1], foot: [0.12, 0.33, 0] },
    });
  } },
];
export const personOf = (kind, nr) => ({ nr, woman: kind.sex === 'female', child: kind.age < 15, old: kind.age > 65 });
