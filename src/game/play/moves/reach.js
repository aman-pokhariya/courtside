// A grab at the ball. It goes for the hand that has the ball when it starts, so
// changing hands in time makes it miss. Computer players wind up first, and you
// can see that coming.
//   got it         the ball is theirs, or it's knocked away
//   hit the arm    nothing happens (by NBA rules that's a foul)
//   missed         off balance for a moment: the way to the basket is free
//   hand changed   they stumble, and that takes longer
import { Vector3 } from 'three';
import { clamp, smooth, toLocal, wrapAngle, yawTo } from '../space.js';
import { GRAVITY } from '../tuning.js';

const TOUCH = 0.17;             // seconds from the start until the hand is there
const AFTER_HIT = 0.38;
const AFTER_BODY = 0.45;
const AFTER_MISS = 0.68;
const AFTER_DODGE = 0.9;
export const REACH_RANGE = 1.75; // metres to the player with the ball

const ball = new Vector3();

// windUp: seconds before the grab in which everybody can see it.
// aim: what is under the dot in the middle of your screen (Court.js), or null.
export function startReach(player, court, { windUp = 0, aim = null } = {}) {
  const { pose, position } = player;
  const victim = court.ball.holder;
  const side = victim.hand;     // where the ball is now: -1 their right hand, 1 their left
  let t = -windUp;
  let end = AFTER_MISS;
  let tried = false;
  const update = (dt) => {
    t += dt;
    if (t < 0) {
      // Stays with them, the hand ready.
      player.nudge(victim.velocity.x * 0.85 * dt, victim.velocity.z * 0.85 * dt);
      player.velocity.copy(victim.velocity).multiplyScalar(0.85);
      player.speed = Math.hypot(player.velocity.x, player.velocity.z);
    } else {
      // A short lunge, then braking.
      const lunge = t < TOUCH ? 2.1 : Math.max(0, 0.9 - (t - TOUCH) * 5);
      player.nudge(Math.sin(player.yaw) * lunge * dt, Math.cos(player.yaw) * lunge * dt);
      player.velocity.set(0, 0, 0);
      player.speed = 0;
    }
    if (t < TOUCH) player.yaw += wrapAngle(yawTo(position, court.ball.position) - player.yaw) * Math.min(1, dt * 16);
    // The hand on the side of the ball goes for it.
    toLocal(ball, court.ball.position, player);
    const right = ball.x < 0.05;
    const palm = right ? pose.rightPalm : pose.leftPalm;
    const ready = windUp ? smooth((t + windUp) / Math.min(0.2, windUp)) * 0.85 : 0;
    const reach = Math.max(t < TOUCH ? ready : 0, smooth(t / 0.13)) * (1 - smooth((t - 0.22) / 0.2));
    const far = Math.hypot(ball.x, ball.z) || 1;
    const share = Math.min(1, 0.86 / far);
    if (t < 0) palm.set((right ? -1 : 1) * 0.36, 1.02, 0.42);
    else if (t < TOUCH + 0.04) palm.set(ball.x * share, clamp(ball.y, 0.55, 1.5), ball.z * share);
    (right ? pose.rightNormal : pose.leftNormal).set(0, -0.8, 0.6);
    (right ? pose.rightFingers : pose.leftFingers).set(0, 0.2, 1);
    pose.rightGrip = right ? reach : 0;
    pose.leftGrip = right ? 0 : reach;
    if (!tried && t >= TOUCH) {
      tried = true;
      const result = court.grab(player, { side, aim });
      if (player.action !== 'reaching') return; // they have the ball now
      if (result === 'dodged') {
        startStumble(player, AFTER_DODGE * (victim.character.signature?.id === 'ankle-breaker' ? 1.35 : 1), right ? 1 : -1);
        return;
      }
      if (result === 'poke') end = AFTER_HIT;
      if (result === 'body') end = AFTER_BODY;
    }
    if (t >= end) player.end();
  };
  // reach: for the red mark around the ball and for the player who has it
  player.begin('reaching', { update, low: true, reach: { victim, side, get left() { return TOUCH - t; } } });
}

// Lost their balance: a wobble, nothing else works meanwhile. Out of a shot or a
// grab the arms come down first, and the feet too.
const ARMS_DOWN = 0.22;
export function startStumble(player, seconds, side = 1) {
  const { pose } = player;
  const { strength, rightGrip, leftGrip } = pose;
  let { lift } = player;
  let falls = 0; // m/s
  let t = 0;
  player.begin('stumbling', {
    low: true,
    update(dt) {
      t += dt;
      const up = 1 - smooth(t / ARMS_DOWN);
      Object.assign(pose, { strength: strength * up, rightGrip: rightGrip * up, leftGrip: leftGrip * up });
      falls += GRAVITY * dt;
      lift = pose.lift = Math.max(0, lift - falls * dt);
      player.velocity.multiplyScalar(Math.max(0, 1 - 7 * dt));
      player.speed = Math.hypot(player.velocity.x, player.velocity.z);
      player.nudge(player.velocity.x * dt, player.velocity.z * dt);
      player.lean = Math.sin(clamp(t / seconds, 0, 1) * Math.PI) * 0.22 * side;
      if (t >= seconds) player.end();
    },
  });
}
