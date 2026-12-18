import { Vector3 } from 'three';

// A full-size ball is about 24 cm across. The player and court use metres.
export const PLAY_BALL_RADIUS = 0.12;

const SPRINT_SPEED = 8.6;
const PUSH_END = 0.16;
const FOLLOW_THROUGH_END = 0.33;
const RECOVERY_END = 0.79;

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

export function createDribbleSample() {
  return { ball: new Vector3(), palm: new Vector3(), dip: 0, wristFlex: 0, inContact: false };
}

// Both points are in player-local metres, with +Z forward. The palm pushes
// the ball down briefly, follows through, and rises to receive the next bounce.
export function sampleDribble(sample, phase, speed, side = 1) {
  const t = wrapPhase(phase);
  const pace = clampPace(speed);
  const top = 0.99 - 0.04 * pace;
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
  const z = 0.265 + 0.12 * pace + (0.025 + 0.04 * pace) * travel;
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
  return sample;
}
