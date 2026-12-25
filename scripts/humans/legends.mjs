// The body and face recipe of every legend: how much of each MakeHuman shape
// target to mix in (0 = none, 1 = the full target). "l-" targets are used for
// both sides of the face. These are hand-tuned tributes, not scans.

// age 0..1 (young..old), muscle and weight 0..1 (0.5 = average).
function build({ african = 1, age = 0, muscle = 0.7, weight = 0.5 }) {
  const out = { 'expression/units/caucasian/mouth-open': -0.03 }; // lips closed
  const put = (name, value) => { if (value > 0.001) out[`macrodetails/${name}`] = (out[`macrodetails/${name}`] ?? 0) + value; };
  for (const [race, share] of [['african', african], ['caucasian', 1 - african]]) {
    put(`${race}-male-young`, share * (1 - age));
    put(`${race}-male-old`, share * age);
  }
  const split = (v) => (v < 0.5 ? [1 - v * 2, v * 2, 0] : [0, 2 - v * 2, v * 2 - 1]);
  const m = split(muscle);
  const w = split(weight);
  ['min', 'average', 'max'].forEach((mn, i) => ['min', 'average', 'max'].forEach((wn, k) => put(`universal-male-young-${mn}muscle-${wn}weight`, m[i] * w[k])));
  return out;
}

export const LEGENDS = {
  // long oval face, slim jaw, soft features
  curry: {
    ...build({ african: 0.6, age: 0.06, muscle: 0.68, weight: 0.4 }),
    'head/head-oval': 0.7, 'head/head-scale-horiz-decr': 0.3, 'head/head-fat-decr': 0.4, 'chin/chin-width-decr': 0.45, 'chin/chin-prominent-incr': 0.15, 'chin/chin-height-incr': 0.12,
    'forehead/forehead-scale-vert-incr': 0.15, 'nose/nose-flaring-incr': 0.15, 'nose/nose-point-width-incr': 0.3,
    'mouth/mouth-lowerlip-volume-incr': 0.2, 'mouth/mouth-upperlip-volume-incr': 0.15, 'mouth/mouth-scale-horiz-incr': 0.2, 'mouth/mouth-angles-up': 0.2,
    'eyes/l-eye-scale-incr': 0.15, 'ears/l-ear-wing-incr': 0.2, 'neck/neck-scale-horiz-decr': 0.3,
  },
  // strong cheekbones, big ears, laugh lines, heavy-lidded eyes
  jordan: {
    ...build({ african: 1, age: 0.24, muscle: 0.8, weight: 0.46 }),
    'head/head-oval': 0.6, 'head/head-round': 0.15, 'head/head-scale-horiz-decr': 0.25, 'head/head-scale-vert-incr': 0.2, 'head/head-fat-decr': 0.25,
    'chin/chin-prominent-incr': 0.3, 'chin/chin-width-decr': 0.2, 'chin/chin-height-incr': 0.25, 'chin/chin-bones-incr': 0.3,
    'cheek/l-cheek-bones-incr': 0.85, 'cheek/l-cheek-inner-decr': 0.3, 'cheek/l-cheek-volume-decr': 0.35, 'nose/nose-scale-horiz-incr': 0.3, 'nose/nose-flaring-incr': 0.45, 'nose/nose-point-width-incr': 0.5,
    'mouth/mouth-lowerlip-volume-incr': 0.2, 'mouth/mouth-upperlip-volume-decr': 0.1, 'mouth/mouth-scale-horiz-incr': 0.55, 'eyes/l-eye-height2-decr': 0.4, 'eyes/l-eye-bag-incr': 0.4,
    'ears/l-ear-wing-incr': 0.8, 'ears/l-ear-scale-incr': 0.5, 'eyebrows/eyebrows-trans-forward': 0.45, 'mouth/mouth-laugh-lines-in': 0.6,
  },
  // narrow face, high cheekbones, arched brows, jaw pushed forward
  kobe: {
    ...build({ african: 0.94, age: 0.1, muscle: 0.72, weight: 0.42 }),
    'head/head-oval': 0.55, 'head/head-invertedtriangular': 0.35, 'head/head-scale-horiz-decr': 0.3, 'head/head-fat-decr': 0.25,
    'chin/chin-prominent-incr': 0.75, 'chin/chin-height-incr': 0.25, 'chin/chin-width-decr': 0.25, 'chin/chin-bones-incr': 0.2,
    'cheek/l-cheek-bones-incr': 0.6, 'nose/nose-scale-horiz-incr': 0.15, 'nose/nose-flaring-incr': 0.35, 'nose/nose-scale-vert-incr': 0.2,
    'mouth/mouth-lowerlip-volume-incr': 0.35, 'mouth/mouth-scale-horiz-incr': 0.15, 'eyebrows/eyebrows-angle-up': 0.45, 'eyebrows/eyebrows-trans-forward': 0.25,
    'ears/l-ear-wing-incr': 0.4, 'eyes/l-eye-corner1-up': 0.2,
  },
  lebron: {
    ...build({ african: 1, age: 0.16, muscle: 0.98, weight: 0.58 }),
    'head/head-square': 0.45, 'head/head-scale-horiz-incr': 0.3, 'head/head-fat-incr': 0.25, 'chin/chin-width-incr': 0.45, 'chin/chin-prominent-incr': 0.3, 'chin/chin-bones-incr': 0.4, 'chin/chin-height-decr': 0.1,
    'cheek/l-cheek-bones-incr': 0.35, 'nose/nose-scale-horiz-incr': 0.65, 'nose/nose-flaring-incr': 0.5, 'nose/nose-point-width-incr': 0.5,
    'mouth/mouth-lowerlip-volume-incr': 0.45, 'mouth/mouth-upperlip-volume-incr': 0.25, 'mouth/mouth-scale-horiz-incr': 0.45, 'eyebrows/eyebrows-trans-forward': 0.8, 'eyebrows/eyebrows-trans-down': 0.45,
    'forehead/forehead-scale-vert-incr': 0.35, 'forehead/forehead-trans-forward': 0.35, 'eyes/l-eye-scale-decr': 0.15, 'neck/neck-scale-horiz-incr': 0.4, 'eyes/l-eye-height2-decr': 0.25,
  },
  // a very big head: long, heavy jaw, full cheeks, narrow eyes
  shaq: {
    ...build({ african: 1, age: 0.17, muscle: 0.92, weight: 0.84 }),
    'head/head-rectangular': 0.5, 'head/head-scale-vert-incr': 0.25, 'head/head-fat-incr': 0.45, 'chin/chin-width-incr': 0.6, 'chin/chin-height-incr': 0.3, 'cheek/l-cheek-volume-incr': 0.45,
    'nose/nose-scale-horiz-incr': 0.7, 'nose/nose-flaring-incr': 0.55, 'nose/nose-point-width-incr': 0.55, 'mouth/mouth-scale-horiz-incr': 0.5,
    'mouth/mouth-lowerlip-volume-incr': 0.4, 'mouth/mouth-upperlip-volume-incr': 0.2, 'eyes/l-eye-scale-decr': 0.35, 'eyes/l-eye-height2-decr': 0.45,
    'eyebrows/eyebrows-trans-forward': 0.5, 'eyebrows/eyebrows-trans-down': 0.2, 'neck/neck-scale-horiz-incr': 0.6, 'neck/neck-scale-depth-incr': 0.4, 'ears/l-ear-wing-incr': 0.2,
  },
  // small, sharp face: cheekbones, pointed chin, big eyes
  iverson: {
    ...build({ african: 0.95, age: 0.03, muscle: 0.62, weight: 0.32 }),
    'head/head-diamond': 0.7, 'head/head-oval': 0.2, 'head/head-scale-vert-decr': 0.25, 'head/head-fat-decr': 0.5, 'chin/chin-width-decr': 0.45, 'chin/chin-triangle': 0.35, 'chin/chin-prominent-incr': 0.2,
    'cheek/l-cheek-bones-incr': 0.7, 'cheek/l-cheek-volume-decr': 0.45, 'nose/nose-flaring-incr': 0.25, 'nose/nose-scale-horiz-incr': 0.1,
    'mouth/mouth-lowerlip-volume-incr': 0.3, 'mouth/mouth-upperlip-volume-incr': 0.25, 'eyes/l-eye-corner1-up': 0.3, 'eyes/l-eye-scale-incr': 0.35, 'ears/l-ear-wing-incr': 0.35,
  },
  // long, narrow, hollow-cheeked, sleepy eyes
  durant: {
    ...build({ african: 1, age: 0.07, muscle: 0.55, weight: 0.28 }),
    'head/head-scale-horiz-decr': 0.5, 'head/head-scale-vert-incr': 0.4, 'head/head-oval': 0.5, 'head/head-fat-decr': 0.45, 'chin/chin-height-incr': 0.4,
    'chin/chin-width-decr': 0.25, 'forehead/forehead-scale-vert-incr': 0.4, 'cheek/l-cheek-volume-decr': 0.45, 'cheek/l-cheek-bones-incr': 0.4, 'nose/nose-flaring-incr': 0.4, 'nose/nose-scale-horiz-incr': 0.3,
    'nose/nose-point-width-incr': 0.45, 'mouth/mouth-lowerlip-volume-incr': 0.45, 'mouth/mouth-upperlip-volume-incr': 0.3, 'mouth/mouth-scale-horiz-incr': 0.2,
    'eyes/l-eye-height2-decr': 0.45, 'neck/neck-scale-vert-incr': 0.4, 'neck/neck-scale-horiz-decr': 0.2, 'ears/l-ear-wing-incr': 0.45,
  },
  // oval face with full cheeks, soft wide nose, full lips, calm eyes under thick brows
  kyrie: {
    ...build({ african: 0.78, age: 0.1, muscle: 0.74, weight: 0.45 }),
    'head/head-oval': 0.5, 'head/head-round': 0.2, 'head/head-scale-horiz-decr': 0.12, 'head/head-scale-vert-incr': 0.1,
    'chin/chin-width-incr': 0.12, 'chin/chin-prominent-incr': 0.2, 'chin/chin-height-incr': 0.15,
    'cheek/l-cheek-bones-incr': 0.45, 'nose/nose-scale-horiz-incr': 0.32, 'nose/nose-flaring-incr': 0.35, 'nose/nose-point-width-incr': 0.5,
    'mouth/mouth-lowerlip-volume-incr': 0.35, 'mouth/mouth-upperlip-volume-incr': 0.3, 'mouth/mouth-scale-horiz-incr': 0.2,
    'eyebrows/eyebrows-trans-forward': 0.4, 'eyebrows/eyebrows-trans-down': 0.4, 'eyes/l-eye-height2-decr': 0.2, 'eyes/l-eye-corner1-up': 0.1, 'eyes/l-eye-scale-incr': 0.12,
    'ears/l-ear-wing-incr': 0.2, 'neck/neck-scale-horiz-incr': 0.1,
  },
};

// How each legend is painted. hair.line moves the hairline in millimetres
// (front, temples, nape); fade = heights (mm from the eye line) where the
// sides start and reach full length; lips multiply the skin colour.
const DARK_LIPS = [0.92, 0.74, 0.78];
export const LOOKS = {
  curry: {
    skin: '#a87150', fair: 0.35, lips: [1.0, 0.7, 0.72],
    eyes: 'hazel', shells: { hair: { tile: 'curls', height: 10, layers: 14, size: 34, soft: true }, beard: { tile: 'curls', height: 2.2, layers: 5, size: 13, soft: true } },
    hair: { style: 'curly', color: '#17100c', line: { front: -7, temples: 1 }, fade: [-22, 44], shade: 0.85, density: 1.3 },
    facialHair: { style: 'light-beard', color: '#1a120d', cover: 0.5, density: 0.75, length: 2.6, shade: 0.34 },
    brows: { color: '#1b120d', thickness: 1.05, arch: 0.5, density: 4.2 },
  },
  jordan: {
    skin: '#6a4430', fair: 0.05, age: 0.5, lips: DARK_LIPS,
    eyes: 'brown', shells: { beard: { tile: 'curls', height: 1.8, layers: 4, size: 12, soft: true } },
    hair: { style: 'bald', color: '#1a120d' },
    facialHair: { style: 'thin-mustache', color: '#120c08', cover: 0.62, density: 2.0, length: 2.2, shade: 0.4 },
    brows: { color: '#150e0a', thickness: 0.92, arch: 0.6, density: 3.4 },
  },
  kobe: {
    skin: '#845236', fair: 0.15, age: 0.15, lips: [0.95, 0.72, 0.75],
    eyes: 'brown', shells: { hair: { tile: 'curls', height: 2.4, layers: 6, size: 14, soft: true }, beard: { tile: 'curls', height: 1.7, layers: 4, size: 12, soft: true } },
    hair: { style: 'buzz', color: '#140e0a', line: { front: -3, temples: 5 }, fade: [-45, -5], shade: 0.8, density: 1.5 },
    facialHair: { style: 'light-beard', color: '#140e0a', cover: 0.45, density: 0.85, length: 1.9, shade: 0.4 },
    brows: { color: '#140e0a', thickness: 0.95, arch: 1.4, lift: 0.6, density: 3.8 },
  },
  lebron: {
    skin: '#6b442e', fair: 0.05, age: 0.35, lips: DARK_LIPS,
    eyes: 'brown', shells: { hair: { tile: 'curls', height: 5, layers: 9, size: 22, soft: true }, beard: { tile: 'curls', height: 5.5, layers: 10, size: 22, soft: true } },
    hair: { style: 'short', color: '#130e0a', line: { front: 14, temples: 12 }, fade: [-35, 25], shade: 0.8, density: 1.4 },
    facialHair: { style: 'full-beard', color: '#110c09', density: 1.5, length: 3.2, shade: 0.72 },
    headband: { y: 63, tilt: 30, height: 43, colour: '#f1f0ec' },
    brows: { color: '#110c09', thickness: 1.12, arch: 0.2, lift: -0.6, density: 4.2 },
  },
  shaq: {
    skin: '#5b3825', fair: 0, age: 0.3, lips: DARK_LIPS,
    eyes: 'brown', shells: { beard: { tile: 'curls', height: 2.4, layers: 6, size: 16, soft: true } },
    hair: { style: 'bald', color: '#120c08' },
    facialHair: { style: 'goatee', color: '#0f0a07', cover: 0.75, density: 1.6, length: 2.4, shade: 0.45 },
    brows: { color: '#0f0a07', thickness: 0.95, density: 3.4 },
  },
  iverson: {
    skin: '#7a4c33', fair: 0.1, lips: [0.95, 0.72, 0.76],
    eyes: 'brown', shells: { beard: { tile: 'curls', height: 2, layers: 5, size: 13, soft: true } },
    hair: { style: 'cornrows', rows: 15, width: 4.7, color: '#100b08', line: { front: -2 }, fade: [-60, -30], shade: 0.5, density: 1.0 },
    facialHair: { style: 'goatee', color: '#0e0a07', cover: 0.55, density: 0.9, length: 2.2, shade: 0.26 },
    headband: { y: 55, tilt: 26, height: 42, colour: '#f4f3f0' },
    brows: { color: '#0e0a07', thickness: 0.88, arch: 1.0, density: 3.6 },
  },
  durant: {
    skin: '#744833', fair: 0.08, lips: [0.94, 0.72, 0.76],
    eyes: 'brown', shells: { hair: { tile: 'curls', height: 8.5, layers: 13, size: 32, soft: true }, beard: { tile: 'curls', height: 2.8, layers: 6, size: 15, soft: true } },
    hair: { style: 'short', color: '#130e0a', line: { front: -2, temples: 5 }, fade: [-42, 12], shade: 0.78, density: 1.3 },
    facialHair: { style: 'light-beard', color: '#110c09', cover: 0.56, density: 0.8, length: 2.8, shade: 0.32 },
    brows: { color: '#110c09', thickness: 0.95, density: 3.6 },
  },
  kyrie: {
    skin: '#8c5839', fair: 0.18, age: 0.14, lips: [0.96, 0.72, 0.74],
    eyes: 'brown', shells: { hair: { tile: 'curls', height: 12, layers: 15, size: 32, soft: true }, beard: { tile: 'curls', height: 5.5, layers: 10, size: 20, soft: true } },
    hair: { style: 'curly', color: '#14100c', line: { front: -8, temples: 2 }, fade: [-34, 34], shade: 0.85, density: 1.4 },
    facialHair: { style: 'full-beard', color: '#13100c', density: 1.7, length: 3.0, shade: 0.76 },
    brows: { color: '#120e0a', thickness: 1.3, arch: 0.1, lift: -1.3, density: 5 },
  },
};
