// Game modes and their rules, as plain functions on plain objects
// (no React, no three.js) so they are easy to read and to unit test.
//
// The game screen keeps one "mode state" object and replaces it with the
// result of these functions:
//   createModeState(modeId, character)
//   tickMode(state, dt)                      -> timer
//   applyShot(state, shot, character)        -> after a shot lands
//   getActiveSpot(state)                     -> where the player must shoot from (or null)
//   getModeScoreboard(state, character)      -> text for the jumbotron

import { getBasePoints } from './scoring.js';

const NORTH_RIM = [0, 3.05, -18.8];

// The five racks of the Three-Point Contest, just behind the north arc:
// left corner, left wing, top of the key, right wing, right corner.
export const THREE_POINT_RACKS = [
  { x: -10.15, z: -17.9, label: 'Left corner' },
  { x: -7.6, z: -10.85, label: 'Left wing' },
  { x: 0, z: -8.05, label: 'Top of the key' },
  { x: 7.6, z: -10.85, label: 'Right wing' },
  { x: 10.15, z: -17.9, label: 'Right corner' },
];
export const BALLS_PER_RACK = 5;

// Around the World: seven spots in a half circle, 6 m from the north rim.
export const WORLD_SPOTS = [-72, -48, -24, 0, 24, 48, 72].map((degrees, index) => {
  const angle = (degrees * Math.PI) / 180;
  return {
    x: Number((Math.sin(angle) * 6.0).toFixed(2)),
    z: Number((NORTH_RIM[2] + Math.cos(angle) * 6.0).toFixed(2)),
    label: `Spot ${index + 1}`,
  };
});

export const SPOT_RADIUS = 1.1;
export const RACK_RADIUS = 0.75; // smaller rings so every rack is fully behind the arc
export const FIRE_STREAK = 3; // makes in a row to catch fire

export const MODES = [
  {
    id: 'shootaround',
    name: 'Shootaround',
    tagline: 'Free play. Both hoops. No clock.',
    description: 'Warm up, test every legend, chase your own rebounds and try layups, dunks, logo threes and half-court heaves.',
    rules: ['2 or 3 points per make', 'Chase the rebounds, or call the ball back', 'Finish whenever you like'],
    timeLimit: null,
    autoReturn: false,
    lowerIsBetter: false,
    unit: 'pts',
    accent: '#3fb8af',
    icon: '🏀',
  },
  {
    id: 'blitz',
    name: '60-Second Blitz',
    tagline: 'Score as many points as you can in 60 s.',
    description: 'The ball comes straight back after every shot. Perfect releases add +1, and once you are on fire every make counts double.',
    rules: ['60 seconds on the clock', '+1 for a perfect release', 'On fire (3 in a row) = double points'],
    timeLimit: 60,
    autoReturn: true,
    lowerIsBetter: false,
    unit: 'pts',
    accent: '#ff6b1a',
    icon: '⏱️',
  },
  {
    id: 'three-point',
    name: 'Three-Point Contest',
    tagline: '5 racks. 25 balls. 60 seconds.',
    description: 'The classic All-Star contest. Each make is 1 point and the last ball of every rack is a money ball worth 2. Move to the next rack automatically.',
    rules: ['1 point per make', 'Money ball (last of each rack) = 2', 'Perfect score: 30'],
    timeLimit: 60,
    autoReturn: true,
    lowerIsBetter: false,
    unit: 'pts',
    accent: '#ffb703',
    icon: '🎯',
  },
  {
    id: 'around-world',
    name: 'Around the World',
    tagline: 'Hit all 7 spots. Fastest time wins.',
    description: 'Make a shot from each glowing spot around the arc to move on. Miss and you shoot again. The clock only stops when you finish.',
    rules: ['Shoot from inside the glowing ring', 'Make it to move to the next spot', 'Lowest time is the record'],
    timeLimit: null,
    autoReturn: true,
    lowerIsBetter: true,
    unit: 's',
    accent: '#a78bfa',
    icon: '🌍',
  },
  {
    id: 'horse',
    name: 'H-O-R-S-E',
    tagline: 'Make a shot. They have to copy it.',
    description: 'You against another legend. Make any shot you like and they have to copy it. Miss a copy and you get a letter. Whoever spells HORSE first loses.',
    rules: ['Copy from the same spot, or with the same layup', 'A missed copy costs a letter', 'The last ten shots can\'t be used again, and no dunks'],
    timeLimit: null,
    versus: true,
    accent: '#f472b6',
    icon: '🐴',
  },
  {
    id: 'one-on-one',
    name: '1 on 1',
    tagline: 'Half court. First to 11.',
    description: 'You against another legend, attack and defence. They guard you, grab at the ball and jump at your shots, so use fakes and step-backs. Then stop them: steal, block and get the rebound.',
    rules: ['1 point inside the arc, 2 outside', 'A close defender makes the green smaller', 'After a steal or rebound, take the ball behind the arc first', 'Defence: Space or JUMP blocks, F or STEAL grabs at the ball'],
    timeLimit: null,
    versus: true,
    accent: '#38bdf8',
    icon: '⚔️',
  },
  {
    id: 'three-on-three',
    name: '3 on 3',
    tagline: 'You and two teammates. NBA or street rules.',
    description: 'You always play whoever has the ball.',
    rules: ['E or PASS: to the teammate with the ring', 'Defence, Q or SWAP: play a teammate'], // more: RULESETS
    timeLimit: null,
    versus: true,
    teams: true,
    accent: '#34d399',
    icon: '🤝',
  },
];

export function getMode(modeId) {
  return MODES.find((mode) => mode.id === modeId) ?? MODES[0];
}

// 3 on 3 has two sets of rules: match/nba.js and match/threes.js.
// seconds: on the clock (NBA: of every quarter), goal: points that win at once.
export const RULESETS = [
  {
    id: 'nba',
    name: 'NBA rules',
    rules: ['Four quarters, 24 seconds to shoot', 'Fouls, free throws and out of bounds', 'Only 3 seconds in the paint'],
    lengths: [{ id: 'short', name: '4 × 1 min', seconds: 60, overtime: 30 }, { id: 'official', name: '4 × 2 min', seconds: 120, overtime: 60 }],
  },
  {
    id: 'street',
    name: 'Street rules',
    rules: ['1 point inside the arc, 2 outside', '12 seconds to shoot', 'No fouls and no lines'],
    lengths: [{ id: 'short', name: 'To 11 · 5 min', goal: 11, seconds: 300 }, { id: 'official', name: 'To 21 · 10 min', goal: 21, seconds: 600 }],
  },
];

export function getRuleset(id) {
  return RULESETS.find((rules) => rules.id === id) ?? RULESETS[0];
}

// How long a game takes: 'short' or 'official'.
export function getLength(rulesId, id) {
  const { lengths } = getRuleset(rulesId);
  return lengths.find((length) => length.id === id) ?? lengths[1];
}

export function createModeState(modeId) {
  const mode = getMode(modeId);
  return {
    modeId: mode.id,
    score: 0,
    makes: 0,
    attempts: 0,
    threes: 0,
    dunks: 0,
    perfects: 0,
    streak: 0,
    bestStreak: 0,
    onFire: false,
    longestMake: 0,
    timeLeft: mode.timeLimit,      // null when there is no clock
    elapsed: 0,
    started: mode.timeLimit === null && mode.id === 'shootaround', // timed modes wait for the countdown
    over: false,
    rack: 0,                       // three-point contest
    ball: 0,
    spot: 0,                       // around the world
    lastPoints: 0,
  };
}

export function startMode(state) {
  return { ...state, started: true };
}

// Advances the clock. Timed modes end at zero.
export function tickMode(state, dt) {
  if (!state.started || state.over) return state;
  const elapsed = state.elapsed + dt;
  if (state.timeLeft === null) return { ...state, elapsed };
  const timeLeft = Math.max(0, state.timeLeft - dt);
  return { ...state, elapsed, timeLeft, over: timeLeft === 0 };
}

export function isClutch(state) {
  return state.timeLeft !== null && state.timeLeft <= 10 && state.timeLeft > 0;
}

// Where the player has to stand, if the mode says so.
export function getActiveSpot(state) {
  if (state.over) return null;
  if (state.modeId === 'three-point') {
    const rack = THREE_POINT_RACKS[state.rack];
    return rack ? { ...rack, radius: RACK_RADIUS, hoop: 'north', moneyBall: state.ball === BALLS_PER_RACK - 1, index: state.rack, total: THREE_POINT_RACKS.length } : null;
  }
  if (state.modeId === 'around-world') {
    const spot = WORLD_SPOTS[state.spot];
    return spot ? { ...spot, radius: SPOT_RADIUS, hoop: 'north', index: state.spot, total: WORLD_SPOTS.length } : null;
  }
  return null;
}

// Points this shot is worth in this mode (0 if missed).
export function getShotPoints(state, shot, character) {
  if (!shot.made) return 0;
  if (state.modeId === 'three-point') return state.ball === BALLS_PER_RACK - 1 ? 2 : 1; // the last one is the money ball
  if (state.modeId === 'around-world') return 1;
  let points = getBasePoints(shot.zone, shot.three);
  if (character?.signature?.id === 'logo-range' && (shot.zone === 'deep' || shot.zone === 'heave')) points += 1;
  if (character?.signature?.id === 'air-time' && shot.zone === 'dunk') points += 1;
  if (state.modeId === 'blitz') {
    if (shot.grade === 'perfect') points += 1;
    if (state.onFire) points *= 2;
  }
  return points;
}

// shot: { made, zone, three, distance, grade }
// Returns { state, points, fireStarted, fireEnded, rackDone, finished }
export function applyShot(state, shot, character) {
  if (state.over) return { state, points: 0 };
  const points = getShotPoints(state, shot, character);
  const streak = shot.made ? state.streak + 1 : 0;
  const onFire = streak >= FIRE_STREAK;
  let next = {
    ...state,
    attempts: state.attempts + 1,
    makes: state.makes + (shot.made ? 1 : 0),
    threes: state.threes + (shot.made && shot.three ? 1 : 0),
    dunks: state.dunks + (shot.made && shot.zone === 'dunk' ? 1 : 0),
    perfects: state.perfects + (shot.grade === 'perfect' ? 1 : 0),
    score: state.score + points,
    streak,
    bestStreak: Math.max(state.bestStreak, streak),
    onFire,
    longestMake: shot.made ? Math.max(state.longestMake, shot.distance ?? 0) : state.longestMake,
    lastPoints: points,
  };
  let rackDone = false;
  if (state.modeId === 'three-point') {
    const ball = state.ball + 1;
    if (ball >= BALLS_PER_RACK) {
      rackDone = true;
      next = { ...next, ball: 0, rack: state.rack + 1 };
      if (next.rack >= THREE_POINT_RACKS.length) next.over = true;
    } else {
      next = { ...next, ball };
    }
  }
  if (state.modeId === 'around-world' && shot.made) {
    rackDone = true;
    next = { ...next, spot: state.spot + 1 };
    if (next.spot >= WORLD_SPOTS.length) next.over = true;
  }
  return { state: next, points, fireStarted: onFire && !state.onFire, fireEnded: !onFire && state.onFire, rackDone, finished: next.over && !state.over };
}

// The number that goes in the record book.
export function getFinalScore(state) {
  return state.modeId === 'around-world' ? Math.round(state.elapsed * 10) / 10 : state.score;
}

// 65 -> '1:05'
export const minutes = (whole) => `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;

export function formatClock(seconds) {
  if (seconds === null || seconds === undefined) return '--';
  const s = Math.max(0, seconds);
  // Round DOWN under ten seconds so 9.97 shows "9.9", never "10.0".
  if (s < 10) return (Math.floor(s * 10) / 10).toFixed(1);
  return minutes(Math.ceil(s));
}

// For the clock above the hoops of the arena: the time, or without one your points.
export function getModeClock(state) {
  if (state.modeId === 'around-world') return { main: minutes(Math.floor(state.elapsed)), label: 'TIME' };
  if (state.timeLeft !== null) return { main: String(Math.ceil(state.timeLeft)), label: 'TIME' };
  return { main: String(state.score), label: 'POINTS' };
}

// Text for the arena jumbotron.
export function getModeScoreboard(state, character) {
  const mode = getMode(state.modeId);
  const base = {
    title: 'C O U R T S I D E   L E G E N D S',
    center: String(character.number),
    centerColor: character.accent,
    accent: character.accent,
    line1: `${character.name.toUpperCase()}  ·  ${mode.name.toUpperCase()}`,
  };
  if (state.modeId === 'around-world') {
    return { ...base, leftLabel: 'SPOT', leftValue: Math.min(state.spot + 1, WORLD_SPOTS.length), rightLabel: 'TIME', rightValue: Math.floor(state.elapsed), line2: state.over ? 'AROUND THE WORLD COMPLETE' : `SPOT ${state.spot + 1} OF ${WORLD_SPOTS.length}` };
  }
  if (state.modeId === 'three-point') {
    return { ...base, leftLabel: 'SCORE', leftValue: state.score, rightLabel: 'CLOCK', rightValue: Math.ceil(state.timeLeft ?? 0), line2: state.over ? 'FINAL' : `RACK ${Math.min(state.rack + 1, 5)}  ·  BALL ${state.ball + 1}${state.ball === BALLS_PER_RACK - 1 ? '  ·  MONEY BALL' : ''}` };
  }
  if (state.modeId === 'blitz') {
    return { ...base, leftLabel: 'POINTS', leftValue: state.score, rightLabel: 'CLOCK', rightValue: Math.ceil(state.timeLeft ?? 0), line2: state.onFire ? 'ON FIRE  ·  DOUBLE POINTS' : `STREAK ${state.streak}  ·  BEST ${state.bestStreak}` };
  }
  return { ...base, leftLabel: 'POINTS', leftValue: state.score, rightLabel: 'MAKES', rightValue: state.makes, line2: state.onFire ? 'ON FIRE' : `${state.makes}/${state.attempts} FG  ·  STREAK ${state.streak}` };
}
