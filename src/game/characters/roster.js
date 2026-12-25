// The playable legends. Everything that makes one player look and play
// different from another lives in this one file:
//   - heightM / build      -> body shape (the avatar is scaled and thickened)
//   - skin / hair / facial -> head and face
//   - kit                  -> jersey, shorts, socks and shoe colours
//   - accessories          -> headbands, sleeves, wristbands...
//   - stats (0-100)        -> how they play (green window size, speed, dunks).
//                             ft = real career free throws, in percent
//   - signature            -> one special ability used by the game rules
//   - celebration          -> the move they do after a big shot
//
// These are fan tributes made of simple 3D shapes, not official likenesses.
// Team names and logos are deliberately left out: wordmarks are city names.

export const ROSTER = [
  {
    id: 'curry',
    name: 'Steph Curry',
    shortName: 'CURRY',
    nickname: 'Chef Curry',
    number: 30,
    position: 'PG',
    era: '2009 - today',
    heightM: 1.88,
    heightLabel: "6'2\"",
    build: { shoulders: 0.94, torso: 0.9, arms: 0.88, legs: 0.9, head: 1.0 },
    skin: '#a0694a',
    hair: { style: 'short-curly', color: '#1c1410' },
    facialHair: { style: 'light-beard', color: '#1c1410' },
    accessories: ['wristband-left'],
    kit: {
      jersey: '#1d428a', trim: '#ffc72c', number: '#ffffff', numberOutline: '#ffc72c',
      shorts: '#1d428a', shortsTrim: '#ffc72c', shortsLength: 1.0,
      socks: '#ffffff', sockHeight: 0.55, shoes: '#1d428a', shoeAccent: '#ffc72c',
      wordmark: 'THE BAY', pinstripes: false,
    },
    stats: { three: 99, mid: 93, inside: 80, dunk: 42, release: 98, speed: 88, handles: 97, ft: 91 },
    signature: { id: 'logo-range', name: 'Logo Range', description: 'Deep threes from way past the arc keep a full-size green window and are worth a bonus point.' },
    celebration: 'night-night',
    bio: 'The greatest shooter of all time. Pulls up from the logo before the defence crosses half court.',
    accent: '#ffc72c',
  },
  {
    id: 'jordan',
    name: 'Michael Jordan',
    shortName: 'JORDAN',
    nickname: 'His Airness',
    number: 23,
    position: 'SG',
    era: '1984 - 2003',
    heightM: 1.98,
    heightLabel: "6'6\"",
    build: { shoulders: 1.04, torso: 1.0, arms: 1.0, legs: 1.0, head: 1.0 },
    skin: '#5b3a28',
    hair: { style: 'bald', color: '#1a120d' },
    facialHair: { style: 'thin-mustache', color: '#1a120d' },
    accessories: ['wristband-left', 'wristband-right'],
    kit: {
      jersey: '#ce1141', trim: '#000000', number: '#ffffff', numberOutline: '#000000',
      shorts: '#ce1141', shortsTrim: '#000000', shortsLength: 1.15,
      socks: '#000000', sockHeight: 0.35, shoes: '#000000', shoeAccent: '#ce1141',
      wordmark: 'CHICAGO', pinstripes: false,
    },
    stats: { three: 82, mid: 99, inside: 97, dunk: 99, release: 93, speed: 95, handles: 93, ft: 84 },
    signature: { id: 'air-time', name: 'Air Time', description: 'Longest hang time in the game: dunks from further out, and every dunk scores a bonus point.' },
    celebration: 'shrug',
    bio: 'Six rings, six Finals MVPs. Took off from the free-throw line and never really came down.',
    accent: '#ce1141',
  },
  {
    id: 'kobe',
    name: 'Kobe Bryant',
    shortName: 'BRYANT',
    nickname: 'Black Mamba',
    number: 24,
    position: 'SG',
    era: '1996 - 2016',
    heightM: 1.98,
    heightLabel: "6'6\"",
    build: { shoulders: 1.02, torso: 0.98, arms: 0.98, legs: 0.98, head: 1.0 },
    skin: '#7a4b31',
    hair: { style: 'buzz', color: '#16100c' },
    facialHair: { style: 'stubble', color: '#16100c' },
    accessories: ['arm-sleeve-right', 'knee-sleeve-left'],
    kit: {
      jersey: '#552583', trim: '#fdb927', number: '#fdb927', numberOutline: '#ffffff',
      shorts: '#552583', shortsTrim: '#fdb927', shortsLength: 1.1,
      socks: '#ffffff', sockHeight: 0.45, shoes: '#fdb927', shoeAccent: '#552583',
      wordmark: 'LOS ANGELES', pinstripes: false,
    },
    stats: { three: 86, mid: 98, inside: 92, dunk: 92, release: 92, speed: 91, handles: 94, ft: 84 },
    signature: { id: 'mamba-mentality', name: 'Mamba Mentality', description: 'Clutch: in the last 10 seconds of a timed game the green window doubles.' },
    celebration: 'jaw-out',
    bio: 'Five rings, 81 points in one night, and a work ethic that became a mentality.',
    accent: '#fdb927',
  },
  {
    id: 'lebron',
    name: 'LeBron James',
    shortName: 'JAMES',
    nickname: 'King James',
    number: 23,
    position: 'SF',
    era: '2003 - today',
    heightM: 2.06,
    heightLabel: "6'9\"",
    build: { shoulders: 1.18, torso: 1.16, arms: 1.15, legs: 1.1, head: 1.02 },
    skin: '#5e3b27',
    hair: { style: 'short', color: '#15100c' },
    facialHair: { style: 'full-beard', color: '#15100c' },
    accessories: ['headband', 'wristband-right'],
    kit: {
      jersey: '#860038', trim: '#fdbb30', number: '#fdbb30', numberOutline: '#ffffff',
      shorts: '#860038', shortsTrim: '#fdbb30', shortsLength: 1.1,
      socks: '#ffffff', sockHeight: 0.4, shoes: '#ffffff', shoeAccent: '#860038',
      wordmark: 'CLEVELAND', pinstripes: false,
    },
    stats: { three: 84, mid: 85, inside: 98, dunk: 99, release: 86, speed: 93, handles: 90, ft: 74 },
    signature: { id: 'freight-train', name: 'Freight Train', description: 'Sprints faster than anyone his size and finishes every dunk with a rim-shaking slam.' },
    celebration: 'flex',
    bio: 'Four rings and the all-time scoring record. A point guard in a power forward\'s body.',
    accent: '#fdbb30',
  },
  {
    id: 'shaq',
    name: "Shaquille O'Neal",
    shortName: "O'NEAL",
    nickname: 'Shaq Diesel',
    number: 32,
    position: 'C',
    era: '1992 - 2011',
    heightM: 2.16,
    heightLabel: "7'1\"",
    build: { shoulders: 1.3, torso: 1.38, arms: 1.3, legs: 1.28, head: 1.08 },
    skin: '#4e2f1f',
    hair: { style: 'bald', color: '#120c08' },
    facialHair: { style: 'goatee', color: '#120c08' },
    accessories: [],
    kit: {
      jersey: '#0077c0', trim: '#000000', number: '#ffffff', numberOutline: '#000000',
      shorts: '#0077c0', shortsTrim: '#000000', shortsLength: 1.25,
      socks: '#ffffff', sockHeight: 0.3, shoes: '#000000', shoeAccent: '#0077c0',
      wordmark: 'ORLANDO', pinstripes: true,
    },
    stats: { three: 30, mid: 52, inside: 99, dunk: 100, release: 70, speed: 72, handles: 60, ft: 53 },
    signature: { id: 'glass-breaker', name: 'Glass Breaker', description: 'Dunks are so strong they can shatter the backboard. Shots from deep are a real struggle.' },
    celebration: 'shimmy',
    bio: 'The most dominant big man ever. Tore down two backboards in his rookie year.',
    accent: '#38bdf8',
  },
  {
    id: 'iverson',
    name: 'Allen Iverson',
    shortName: 'IVERSON',
    nickname: 'The Answer',
    number: 3,
    position: 'PG',
    era: '1996 - 2010',
    heightM: 1.83,
    heightLabel: "6'0\"",
    build: { shoulders: 0.92, torso: 0.86, arms: 0.85, legs: 0.88, head: 0.98 },
    skin: '#6b422c',
    hair: { style: 'cornrows', color: '#120d0a' },
    facialHair: { style: 'thin-mustache', color: '#120d0a' },
    accessories: ['headband', 'arm-sleeve-right', 'wristband-left'],
    kit: {
      jersey: '#ffffff', trim: '#006bb6', number: '#ed174c', numberOutline: '#006bb6',
      shorts: '#ffffff', shortsTrim: '#006bb6', shortsLength: 1.35,
      socks: '#ffffff', sockHeight: 0.3, shoes: '#ffffff', shoeAccent: '#ed174c',
      wordmark: 'PHILLY', pinstripes: false,
    },
    stats: { three: 84, mid: 89, inside: 86, dunk: 58, release: 96, speed: 99, handles: 99, ft: 78 },
    signature: { id: 'crossover', name: 'The Crossover', description: 'Fastest player in the game, with the quickest first step: he speeds up and changes direction almost twice as fast as anyone else, right out of a hand change.' },
    celebration: 'ear-cup',
    bio: 'Pound for pound the toughest scorer ever. His crossover made legends fall down.',
    accent: '#ed174c',
  },
  {
    id: 'durant',
    name: 'Kevin Durant',
    shortName: 'DURANT',
    nickname: 'Slim Reaper',
    number: 35,
    position: 'SF',
    era: '2007 - today',
    heightM: 2.11,
    heightLabel: "6'11\"",
    build: { shoulders: 0.98, torso: 0.86, arms: 0.84, legs: 0.86, head: 0.98 },
    skin: '#6a4230',
    hair: { style: 'short', color: '#15100c' },
    facialHair: { style: 'light-beard', color: '#15100c' },
    accessories: ['wristband-right'],
    kit: {
      jersey: '#007ac1', trim: '#ef3b24', number: '#ffffff', numberOutline: '#ef3b24',
      shorts: '#007ac1', shortsTrim: '#ef3b24', shortsLength: 1.15,
      socks: '#ffffff', sockHeight: 0.7, shoes: '#ef3b24', shoeAccent: '#ffffff',
      wordmark: 'OKC', pinstripes: false,
    },
    stats: { three: 93, mid: 97, inside: 90, dunk: 86, release: 91, speed: 86, handles: 88, ft: 88 },
    signature: { id: 'high-release', name: 'Unblockable', description: 'Highest release point in the game: mid-range shots get the widest green window.' },
    celebration: 'reaper',
    bio: 'A seven-footer with a guard\'s jumper. Four scoring titles, two Finals MVPs.',
    accent: '#ef3b24',
  },
  {
    id: 'kyrie',
    name: 'Kyrie Irving',
    shortName: 'IRVING',
    nickname: 'Uncle Drew',
    number: 11,
    position: 'PG',
    era: '2011 - today',
    heightM: 1.88,
    heightLabel: "6'2\"",
    build: { shoulders: 0.97, torso: 0.94, arms: 0.93, legs: 0.94, head: 1.0 },
    skin: '#8d5a3b',
    hair: { style: 'short-curly', color: '#14100c' },
    facialHair: { style: 'full-beard', color: '#15100c' },
    accessories: ['knee-sleeve-left'],
    kit: {
      jersey: '#0b2240', trim: '#b8c4ca', number: '#ffffff', numberOutline: '#00538c',
      shorts: '#0b2240', shortsTrim: '#b8c4ca', shortsLength: 1.0,
      socks: '#ffffff', sockHeight: 0.5, shoes: '#ffffff', shoeAccent: '#0b2240',
      wordmark: 'DALLAS', pinstripes: false,
    },
    stats: { three: 91, mid: 94, inside: 92, dunk: 38, release: 90, speed: 91, handles: 100, ft: 89 },
    signature: { id: 'ankle-breaker', name: 'Ankle Breaker', description: 'The quickest hand change in the game. Defenders who reach and miss are off balance for longer, and his layups have a bigger green window.' },
    celebration: 'finger-up',
    bio: 'The best handle basketball has ever seen. Finishes with either hand, and hit the shot that won the 2016 title.',
    accent: '#a9c7e8',
  },
];

export const DEFAULT_CHARACTER_ID = 'curry';

export function getCharacter(id) {
  return ROSTER.find((player) => player.id === id) ?? ROSTER[0];
}

// One number per player for the select screen.
export function getOverall(stats) {
  const { three, mid, inside, dunk, release, speed, handles } = stats;
  return Math.round(three * 0.2 + mid * 0.18 + inside * 0.16 + dunk * 0.1 + release * 0.12 + speed * 0.12 + handles * 0.12);
}

// Movement speed multiplier from the speed stat (Iverson 1.12x, Shaq 0.9x).
export function getSpeedFactor(character) {
  return 0.72 + character.stats.speed * 0.0041;
}

// Scale applied to the 1.88 m base avatar.
export function getHeightScale(character) {
  return character.heightM / 1.88;
}
