// Where things are on the court, in metres. x runs across, z along; the north
// hoop is at -z.

export const COURT_PLAY_AREA = {
  halfW: 11,   // playing lines x in [-11, 11] (22m wide)
  halfL: 21,   // playing lines z in [-21, 21] (42m long)
};

// The painted lines (venues/shared/courtLines.js draws them), from the middle.
export const LINES = {
  side: 10.6,       // x of the sidelines
  base: 20.6,       // z of the baselines
  paint: 2.58,      // half the width of the lane
  freeThrow: 12.63, // z of the free-throw lines
};

export const COURT_BOUNDS = {
  minX: -14.0,
  maxX: 14.0,
  minZ: -24.2,
  maxZ: 24.2,
};

// On your own: a little past the middle, so the hoop you look at is the closest one.
export const PLAYER_START = [0, 0, -4];

export const HOOPS = [
  { id: 'north', rim: [0, 3.05, -18.8], backboardZ: -19.55, dirZ: 1 },
  { id: 'south', rim: [0, 3.05, 18.8], backboardZ: 19.55, dirZ: -1 },
];
