import { Vector3 } from 'three';

// A full-size ball is about 24 cm across. The player and court use metres.
export const PLAY_BALL_RADIUS = 0.12;

const SPRINT_SPEED = 8.6;
const PUSH_END = 0.16;
const FOLLOW_THROUGH_END = 0.33;
const RECOVERY_END = 0.79;
const AHEAD = { z: 0.32, y: 0.15 }; // metres, seen through the player's own eyes

function clampPace(speed) {
  return Math.max(0, Math.min(1, speed / SPRINT_SPEED));
}

function wrapPhase(phase) {
  const remainder = phase % 1;
  return remainder < 0 ? remainder + 1 : remainder;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

export function advanceDribblePhase(phase, delta, speed) {
  const period = 0.72 - 0.2 * clampPace(speed);
  return wrapPhase(phase + delta / period);
}

const createHand = () => ({ palm: new Vector3(), hold: 0, flex: 0, roll: 0 });

export function createDribbleSample() {
  return {
    ball: new Vector3(),
    palm: new Vector3(),        // of the hand that dribbles
    dip: 0,
    wristFlex: 0,
    inContact: false,
    // Both hands, for the body. hold: how much this one is on the ball (0..1),
    // roll: how far its palm is turned toward the middle (radians).
    right: createHand(),
    left: createHand(),
    side: -1,                   // where the ball is: -1 on the right .. 1 on the left
  };
}

// Both points are in player-local metres, with +Z forward. The palm pushes
// the ball down briefly, follows through, and rises to receive the next bounce.
// side: -1 with the right hand, 1 with the left one. ahead: 0..1, higher and
// further in front of the body, so that you can see the hand and the ball through
// the player's own eyes.
export function sampleDribble(sample, phase, speed, side = 1, ahead = 0) {
  const t = wrapPhase(phase);
  const pace = clampPace(speed);
  const top = 0.99 - 0.04 * pace + AHEAD.y * ahead;
  const pushDepth = 0.073 - 0.018 * pace;
  const releasedHeight = top - pushDepth;
  // Height derivatives below are expressed per unit of normalized bounce phase.
  const releaseVelocity = -2 * pushDepth / PUSH_END;
  const floorPhase = 0.48 + 0.02 * pace;
  const floor = PLAY_BALL_RADIUS;
  let height;

  if (t < PUSH_END) {
    height = top - pushDepth * (t / PUSH_END) ** 2;
  } else if (t < floorPhase) {
    const elapsed = t - PUSH_END;
    const fallDuration = floorPhase - PUSH_END;
    // Choose the fall acceleration so it meets the floor at the bounce beat,
    // with a starting velocity continuous with the palm's push.
    const fallAcceleration = 2 * (floor - releasedHeight - releaseVelocity * fallDuration) / fallDuration ** 2;
    height = releasedHeight + releaseVelocity * elapsed + 0.5 * fallAcceleration * elapsed ** 2;
  } else {
    const remaining = (1 - t) / (1 - floorPhase);
    height = top - (top - floor) * remaining ** 2;
  }

  // Send the bounce out in front, then catch it closer to the hip again.
  const travel = Math.sin(Math.PI * t) ** 2;
  const x = side * (0.32 + 0.05 * pace + 0.018 * travel);
  const z = 0.265 + 0.12 * pace + (0.025 + 0.04 * pace) * travel + AHEAD.z * ahead;
  sample.ball.set(x, Math.max(floor, height), z);

  const releasePalmY = releasedHeight + floor;
  const followDuration = FOLLOW_THROUGH_END - PUSH_END;
  const followPalmY = releasePalmY + releaseVelocity * followDuration / 2;
  const readyPalmY = top + floor + 0.045;
  let palmY = height + floor;
  if (t >= PUSH_END && t < FOLLOW_THROUGH_END) {
    const u = (t - PUSH_END) / followDuration;
    palmY = releasePalmY + releaseVelocity * followDuration * (u - u * u / 2);
  } else if (t >= FOLLOW_THROUGH_END && t < RECOVERY_END) {
    const u = smoothstep((t - FOLLOW_THROUGH_END) / (RECOVERY_END - FOLLOW_THROUGH_END));
    palmY = followPalmY + (readyPalmY - followPalmY) * u;
  } else if (t >= RECOVERY_END) {
    const u = smoothstep((t - RECOVERY_END) / (1 - RECOVERY_END));
    palmY = readyPalmY - 0.045 * u;
  }

  const handRetraction = t < PUSH_END ? 0 : Math.sin(Math.PI * (t - PUSH_END) / (1 - PUSH_END)) ** 2;
  sample.palm.set(x - side * 0.035 * handRetraction, palmY, z - 0.055 * handRetraction);
  sample.dip = 0.5 + 0.5 * Math.cos(2 * Math.PI * (t - FOLLOW_THROUGH_END));
  sample.wristFlex = t < PUSH_END
    ? smoothstep(t / PUSH_END)
    : 1 - smoothstep(Math.min(1, (t - PUSH_END) / followDuration));
  sample.inContact = t < PUSH_END;
  sample.side = side;
  const hand = side < 0 ? sample.right : sample.left;
  hand.palm.copy(sample.palm);
  Object.assign(hand, { hold: 1, flex: sample.wristFlex, roll: 0 });
  (side < 0 ? sample.left : sample.right).hold = 0;
  return sample;
}

// ---- from one hand to the other ----------------------------------------------------
// A crossover: one hand pushes the ball across, it touches the floor in front of
// the feet and comes up into the other hand. A ball that is on its way up
// already goes straight there.
const CROSS_DOWN = 0.15;  // seconds from the hand to the floor
const CROSS_UP = 0.22;    // ... and up to the other hand
const PUSHING = 0.45;     // share of the way down that the old hand stays on the ball
const TAKES = 0.42;       // share of the way up at which the new hand meets it
const INWARD = 0.75;      // how far the palms are turned toward the middle (radians)

export const createCross = () => ({ active: false, time: 0, down: 0, up: 0, side: 1, from: new Vector3() });
export const crossSeconds = ({ down, up }) => down + up;

// sample: the dribble at this moment, phase: of the bounce, side: the new one,
// slow: more than 1 takes longer
export function startCross(cross, sample, phase, side, slow = 1) {
  const height = Math.max(0, Math.min(1, (sample.ball.y - PLAY_BALL_RADIUS) / 0.87));
  const rises = phase > 0.5 && phase < 0.82;
  Object.assign(cross, { active: true, time: 0, side });
  cross.down = rises ? 0 : (0.04 + (CROSS_DOWN - 0.04) * height) * slow;
  cross.up = (rises ? 0.13 + 0.12 * (1 - height) : CROSS_UP) * slow;
  cross.from.copy(sample.ball);
}

const there = createDribbleSample();
const meeting = new Vector3();

function crossingBall(target, { from, down, up }, time) {
  const total = down + up;
  const across = Math.min(1, time / total);
  const to = there.ball;
  target.x = from.x + (to.x - from.x) * across;
  target.z = from.z + (to.z - from.z) * across + 0.14 * Math.sin(Math.PI * across);
  if (time < down) target.y = PLAY_BALL_RADIUS + (from.y - PLAY_BALL_RADIUS) * (1 - (time / down) ** 1.5);
  else {
    const low = down ? PLAY_BALL_RADIUS : from.y;
    target.y = to.y - (to.y - low) * (1 - Math.min(1, (time - down) / up)) ** 2;
  }
  return across;
}

// The palm on the ball, turned inward by `roll`. side: of the hand
function palmOn(hand, ball, side, roll) {
  hand.roll = roll;
  hand.palm.set(ball.x + side * Math.sin(roll) * PLAY_BALL_RADIUS, ball.y + Math.cos(roll) * PLAY_BALL_RADIUS, ball.z);
}

export function sampleCross(sample, cross, speed, ahead = 0) {
  const { side, down, up } = cross;
  const time = Math.min(cross.time, down + up);
  sampleDribble(there, 0, speed, side, ahead); // where the ball ends, and the other hand
  const across = crossingBall(sample.ball, cross, time);
  const [old, next] = side < 0 ? [sample.left, sample.right] : [sample.right, sample.left];

  // The old hand pushes and lets go.
  const lets = (down || up * 0.4) * PUSHING;
  if (time <= lets) palmOn(old, sample.ball, -side, INWARD * smoothstep(time / lets));
  else {
    crossingBall(meeting, cross, lets);
    palmOn(old, meeting, -side, INWARD);
    old.palm.x += side * 0.12 * smoothstep(Math.min(1, (time - lets) / 0.12));
  }
  old.hold = 1 - smoothstep(Math.min(1, Math.max(0, time - lets) / 0.16));
  old.flex = 0.6 * old.hold;

  // The new one waits where the ball will come up, and goes along with it.
  const takes = down + up * TAKES;
  if (time < takes) {
    crossingBall(meeting, cross, takes);
    palmOn(next, meeting, side, INWARD);
  } else palmOn(next, sample.ball, side, INWARD * (1 - smoothstep((time - takes) / (down + up - takes))));
  next.hold = smoothstep(Math.min(1, time / takes));
  next.flex = 0;

  sample.palm.copy(next.palm);
  sample.inContact = time <= lets || time >= takes;
  sample.side = -side + 2 * side * smoothstep(across);
  sample.dip = 0.26 + 0.9 * Math.sin(Math.PI * across);
  sample.wristFlex = 0;
  return sample;
}
