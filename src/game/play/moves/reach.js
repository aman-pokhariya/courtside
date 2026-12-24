// A grab at the ball. If it works the ball is loose, if not the defender is off
// balance for a moment and the way to the basket is free.
import { Vector3 } from 'three';
import { clamp, smooth, toLocal, wrapAngle, yawTo } from '../space.js';

const TOUCH = 0.17;
const AFTER_HIT = 0.38;
const AFTER_MISS = 0.68;
export const REACH_RANGE = 1.75; // metres to the player with the ball

const ball = new Vector3();

export function startReach(player, court) {
  const { pose, position } = player;
  let t = 0;
  let end = AFTER_MISS;
  let tried = false;
  const update = (dt) => {
    t += dt;
    // A short lunge, then braking.
    const lunge = t < TOUCH ? 2.1 : Math.max(0, 0.9 - (t - TOUCH) * 5);
    player.nudge(Math.sin(player.yaw) * lunge * dt, Math.cos(player.yaw) * lunge * dt);
    player.velocity.set(0, 0, 0);
    player.speed = 0;
    if (t < TOUCH) player.yaw += wrapAngle(yawTo(position, court.ball.position) - player.yaw) * Math.min(1, dt * 16);
    // The hand on the side of the ball goes for it.
    toLocal(ball, court.ball.position, player);
    const right = ball.x < 0.05;
    const palm = right ? pose.rightPalm : pose.leftPalm;
    const reach = smooth(t / 0.13) * (1 - smooth((t - 0.22) / 0.2));
    const far = Math.hypot(ball.x, ball.z) || 1;
    const share = Math.min(1, 0.86 / far);
    if (t < TOUCH + 0.04) palm.set(ball.x * share, clamp(ball.y, 0.55, 1.5), ball.z * share);
    (right ? pose.rightNormal : pose.leftNormal).set(0, -0.8, 0.6);
    (right ? pose.rightFingers : pose.leftFingers).set(0, 0.2, 1);
    pose.rightGrip = right ? reach : 0;
    pose.leftGrip = right ? 0 : reach;
    if (!tried && t >= TOUCH) {
      tried = true;
      if (court.grab(player)) end = AFTER_HIT;
    }
    if (t >= end) player.end();
  };
  player.begin('reaching', { update, low: true });
}

// Lost their balance: a wobble, nothing else works meanwhile.
export function startStumble(player, seconds, side = 1) {
  let t = 0;
  player.begin('stumbling', {
    low: true,
    update(dt) {
      t += dt;
      player.velocity.multiplyScalar(Math.max(0, 1 - 7 * dt));
      player.speed = Math.hypot(player.velocity.x, player.velocity.z);
      player.nudge(player.velocity.x * dt, player.velocity.z * dt);
      player.lean = Math.sin(clamp(t / seconds, 0, 1) * Math.PI) * 0.22 * side;
      if (t >= seconds) player.end();
    },
  });
}
