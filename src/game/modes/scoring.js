// Pure basketball rules: where a shot was taken from, how big the green
// window on the shot meter is for this player, and how the release is graded.
// No React and no three.js here, so it is easy to unit test (tests/scoring.test.js).

// ---- Court geometry -------------------------------------------------------
// The court floor is a 1024 x 2048 px canvas stretched over 22 m x 42 m
// (see court/ballTextures.js). These numbers are the painted lines, in px,
// so the scoring always matches what players see on the floor.
export const COURT_PX = {
  width: 1024,
  height: 2048,
  metresX: 22,
  metresZ: 42,
  pad: 18,               // outer boundary line inset
  hoopFromBaseline: 108, // centre of the hoop circle, measured from the baseline
  cornerX: 96,           // the straight corner-three lines sit 96 px in from each side
  cornerStraight: 265,   // ...and run 265 px out from the baseline
};
const CX = COURT_PX.width / 2;
export const THREE_ARC_RADIUS_PX = Math.hypot(CX - COURT_PX.cornerX, COURT_PX.cornerStraight - COURT_PX.hoopFromBaseline);

const PX_PER_M_X = COURT_PX.width / COURT_PX.metresX;
const PX_PER_M_Z = COURT_PX.height / COURT_PX.metresZ;

// World metres -> floor canvas pixels. World z = -21 is the north baseline (top of the canvas).
export function toCourtPx(x, z) {
  return { px: (x + COURT_PX.metresX / 2) * PX_PER_M_X, py: (z + COURT_PX.metresZ / 2) * PX_PER_M_Z };
}

// Is (x, z) behind the three-point line of the hoop being shot at?
// rimZ picks the hoop (negative = north). Standing ON the line counts as a
// two, like the real rule; anything from the other half of the court is a three.
export function isThreePointer(x, z, rimZ = z) {
  const north = rimZ < 0;
  if (north ? z > 0 : z < 0) return true;
  const { px, py } = toCourtPx(x, z);
  // Distance out from that hoop's baseline, in px.
  const fromBaseline = north ? py - COURT_PX.pad : COURT_PX.height - COURT_PX.pad - py;
  const sideways = Math.abs(px - CX);
  if (fromBaseline <= COURT_PX.cornerStraight) return sideways > CX - COURT_PX.cornerX + 3;
  return Math.hypot(sideways, fromBaseline - COURT_PX.hoopFromBaseline) > THREE_ARC_RADIUS_PX + 3;
}

// ---- Zones ----------------------------------------------------------------
export const DEEP_RANGE_M = 11.2;  // "logo range": well past the arc
export const HEAVE_RANGE_M = 16;   // half-court heaves
export const PAINT_RANGE_M = 3.2;

// How far from the rim a player can take off for a dunk.
export function getDunkRange(character) {
  if (character.stats.dunk < 55) return 0; // shooters lay it up instead
  const base = 1.5 + (character.stats.dunk - 55) * 0.02; // 1.5 m .. 2.4 m
  return character.signature?.id === 'air-time' ? base + 1.6 : base;
}

// zone: 'dunk' | 'layup' | 'paint' | 'mid' | 'three' | 'deep' | 'heave'
export function getShotZone(character, x, z, rim) {
  const distance = Math.hypot(x - rim[0], z - rim[2]);
  const three = isThreePointer(x, z, rim[2]);
  let zone;
  if (distance <= getDunkRange(character)) zone = 'dunk';
  else if (distance <= 1.7) zone = 'layup';
  else if (!three && distance <= PAINT_RANGE_M) zone = 'paint';
  else if (!three) zone = 'mid';
  else if (distance >= HEAVE_RANGE_M) zone = 'heave';
  else if (distance >= DEEP_RANGE_M) zone = 'deep';
  else zone = 'three';
  return { zone, distance, three };
}

// The same place for somebody who doesn't dunk from there.
export function withoutDunk(spot) {
  if (spot.zone !== 'dunk') return spot;
  return { ...spot, zone: spot.distance <= 1.7 ? 'layup' : spot.distance <= PAINT_RANGE_M ? 'paint' : 'mid' };
}

export const ZONE_LABELS = {
  dunk: 'Dunk', layup: 'Layup', paint: 'Paint', mid: 'Mid-range', three: 'Three', deep: 'Logo range', heave: 'Half-court heave', free: 'Free throw',
};

// A name for where a shot came from. The hoop is at the top, as on a drawing
// board: the smaller x is the left side.
const LAYUP_NAMES = { finger: 'Finger roll', reverse: 'Reverse layup', euro: 'Euro step', floater: 'Floater', power: 'Power layup' };
export function describeShot({ x, z, zone, three, style, hoopId }) {
  if (style) return LAYUP_NAMES[style];
  if (zone === 'dunk') return 'Dunk';
  const flip = hoopId === 'south' ? -1 : 1;
  const [across, out] = [x * flip, z * flip + 18.8]; // metres beside and in front of the rim
  const side = across < 0 ? 'left' : 'right';
  const angle = (Math.atan2(Math.abs(across), out) * 180) / Math.PI; // 0 = straight on, 90 = from the side
  if (zone === 'heave') return 'Half-court heave';
  if (zone === 'deep') return 'Logo three';
  if (three) return out < 2.6 ? `Three from the ${side} corner` : angle < 22 ? 'Three from the top' : `Three from the ${side} wing`;
  if (angle < 14 && out > 4.6 && out < 6.6) return 'Free throw';
  const range = zone === 'paint' ? 'Short jumper' : 'Mid-range jumper';
  return angle < 14 ? `${range}, straight on` : angle > 68 ? `${range}, ${side} baseline` : `${range}, ${side} side`;
}

// ---- Shot meter -----------------------------------------------------------
// The meter fills from 0 to 1 and back. Releasing inside the green window
// scores; the narrow bright centre is a PERFECT release (always a swish).
export const METER_CENTER = 0.74;

const BASE_WIDTH = { layup: 0.4, paint: 0.27, mid: 0.2, three: 0.16, deep: 0.1, heave: 0.05, dunk: 0.5 };

export function ratingFor(stats, zone) {
  if (zone === 'mid') return stats.mid;
  if (zone === 'three' || zone === 'deep' || zone === 'heave') return stats.three;
  if (zone === 'dunk') return stats.dunk;
  if (zone === 'free') return stats.ft;
  return stats.inside;
}

// A free throw: nobody is in the way, so only the shooter counts. As wide as
// their real percentage is good (Curry 91 %, O'Neal 53 %).
const freeThrowWidth = ({ ft }) => 0.15 * Math.max(0.3, (ft - 35) / 56);

// context: { clutch, onFire, ease: 1 = normal, less = harder }
export function getGreenWindow(character, zone, context = {}) {
  const rating = ratingFor(character.stats, zone);
  let width = (BASE_WIDTH[zone] ?? 0.16) * (0.4 + (rating / 100) * 0.8);
  const signature = character.signature?.id;
  if (signature === 'logo-range' && (zone === 'deep' || zone === 'heave')) width = Math.max(width, BASE_WIDTH.three * 1.12);
  if (signature === 'high-release' && zone === 'mid') width *= 1.3;
  if (signature === 'ankle-breaker' && (zone === 'layup' || zone === 'paint')) width *= 1.2;
  if (signature === 'mamba-mentality' && context.clutch) width *= 2;
  if (context.onFire) width *= 1.35;
  width *= context.ease ?? 1;
  if (zone === 'free') width = freeThrowWidth(character.stats);
  width = Math.min(0.5, Math.max(0.035, width));
  const perfect = Math.max(0.02, width * 0.28);
  return {
    center: METER_CENTER,
    width,
    start: METER_CENTER - width / 2,
    end: METER_CENTER + width / 2,
    perfectStart: METER_CENTER - perfect / 2,
    perfectEnd: METER_CENTER + perfect / 2,
  };
}

// How fast the meter moves (meter units per second). Quick-release players
// get a slightly slower-feeling meter, so their timing is easier.
export function getMeterSpeed(character) {
  return 1.32 - character.stats.release * 0.0025;
}

// grade: 'perfect' | 'good' | 'early' | 'late'
export function gradeRelease(power, window) {
  if (power >= window.perfectStart && power <= window.perfectEnd) return 'perfect';
  if (power >= window.start && power <= window.end) return 'good';
  return power < window.start ? 'early' : 'late';
}

// How often a shot that just misses the green rolls in all the same. window.luck
// can make it less (a defender in front of you).
export const LUCK = 0.3;

// Turns a graded release into what happens to the ball.
// outcome: 'swish' | 'make' | 'rim-in' | 'rim-out' | 'short' | 'long'
// random is injectable so tests are deterministic.
export function resolveShot(grade, power, window, random = Math.random) {
  if (grade === 'perfect') return { made: true, outcome: 'swish' };
  if (grade === 'good') return random() < 0.55 ? { made: true, outcome: 'swish' } : { made: true, outcome: 'make' };
  const miss = grade === 'early' ? window.start - power : power - window.end;
  if (miss < 0.05) return random() < (window.luck ?? LUCK) ? { made: true, outcome: 'rim-in' } : { made: false, outcome: 'rim-out' };
  return { made: false, outcome: grade === 'early' ? 'short' : 'long' };
}

// Base points before any mode bonuses.
export function getBasePoints(zone, three) {
  return three || zone === 'three' || zone === 'deep' || zone === 'heave' ? 3 : 2;
}
