// Who sits where, and what they wear. No three.js: the tests run this in Node.

export function seededRandom(seed) {
  let value = Math.floor(seed * 9301 + 49297) % 2147483647;
  if (value <= 0) value += 2147483646;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

const HAIR = {
  dark: ['#0b0908', '#120d0a', '#17110d', '#1d140f'],
  light: ['#1f1510', '#2b1c12', '#3d2817', '#4d321c', '#6b4a2a', '#8a6236', '#b08a52', '#5a2a14'],
  old: ['#8f8c88', '#a9a6a2', '#c4c1bc', '#6f6b67', '#d6d3ce'],
};
// Real crowds wear a lot of dark, white and grey.
const SHIRTS = [
  '#15171b', '#1b1e24', '#23272e', '#2c3038', '#3a3f48', '#e9e8e3', '#dcdad4', '#c9c8c4', '#8d9298', '#6a6f77',
  '#1d2b4b', '#2a3d66', '#4a6186', '#7f97b5', '#742025', '#8e2d2f', '#a8564a', '#2f5540', '#4d5b38', '#4a3a5e',
  '#a87a2f', '#b8693a', '#5d4434', '#b9a98c', '#27606b', '#9c4b63', '#c58f9b', '#2f6ea3',
];
const TROUSERS = ['#1f2a40', '#263552', '#33466a', '#4b6187', '#161719', '#1d1e21', '#2b2c30', '#4a4b4f', '#6d6353', '#8b7f69', '#3a3328', '#1f2a40'];
const EXTRAS = ['#e9e8e3', '#d8d6cf', '#15171b', '#8d9298', '#b8862b', '#742025', '#1d2b4b'];

const bytes = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lightness = (hex) => bytes(hex).reduce((sum, v) => sum + v, 0) / 765;

// seats: [{ position: [x, y, z] }]; team: the home colours [main, second];
// fans: how many wear them (0..1). Returns one entry per person.
export function seatPeople({ seats, density, seed, kinds, outfits, team = null, fans = 0.3, children = true }) {
  const random = seededRandom(seed * 131 + 7);
  const pick = (list) => list[Math.floor(random() * list.length)];
  let last = -1;
  let before = -1;
  return seats.filter(() => random() < density).map(({ position }) => {
    let kind;
    do kind = Math.floor(random() * kinds.length); while (kind === last || kind === before || (!children && kinds[kind].age < 15));
    before = last;
    last = kind;
    const { hat, age, dark, woman } = kinds[kind];
    const fan = team && random() < fans;
    let shirt = fan ? team[random() < 0.7 ? 0 : 1] : pick(SHIRTS);
    // Women more often wear plain tops, fans more often jerseys and prints.
    let outfit = Math.floor(random() * outfits);
    if (fan) outfit = pick([0, 1, 2, 2, 3, 1]);
    else if (woman && random() < 0.5) outfit = pick([0, 3, 4, 5]);
    if (age > 60 && (outfit === 2 || outfit === 7)) outfit = pick([4, 6]);
    if (outfit === 6 && !fan && random() < 0.5) shirt = pick(['#e9e8e3', '#7f97b5', '#4a6186', '#b9a98c']);
    let extra = fan ? team[shirt === team[0] ? 1 : 0] : pick(EXTRAS);
    if (!fan && Math.abs(lightness(extra) - lightness(shirt)) < 0.25) extra = lightness(shirt) > 0.4 ? '#1b1e24' : '#dcdad4';
    const hair = pick(age > 60 ? HAIR.old : dark ? HAIR.dark : HAIR.light);
    return {
      position: [position[0] + (random() - 0.5) * 0.08, position[1], position[2] + (random() - 0.5) * 0.04],
      turn: (random() - 0.5) * 0.24,
      size: 0.95 + random() * 0.09,
      kind,
      outfit,
      shirt: bytes(shirt),
      trousers: bytes(pick(TROUSERS)),
      extra: bytes(extra),
      hair: bytes(hair),
      hat: Boolean(hat),
      top: bytes(hat ? (fan ? team[random() < 0.5 ? 0 : 1] : pick(['#15171b', '#23272e', '#742025', '#1d2b4b', '#6a6f77', '#4d5b38'])) : hair),
      tint: 0.84 + random() * 0.3,   // lighter or darker skin
      light: 0.86 + random() * 0.24, // nobody sits in exactly the same light
      temper: random(),              // 0 = jumps up for everything, 1 = very calm
      fan: Boolean(fan),
    };
  });
}

// Neighbours are drawn together, a block at a time: blocks that are behind you
// are skipped, and blocks far away get simpler bodies.
export function intoBlocks(people, size) {
  const reach = [0, 2].map((axis) => {
    const values = people.map(({ position }) => position[axis]);
    return Math.max(...values) - Math.min(...values);
  });
  const axis = reach[0] >= reach[1] ? 0 : 2;
  const sorted = [...people].sort((a, b) => a.position[axis] - b.position[axis]);
  const count = Math.max(1, Math.round(sorted.length / size));
  return Array.from({ length: count }, (_, i) => sorted.slice(Math.round((i * sorted.length) / count), Math.round(((i + 1) * sorted.length) / count)));
}
