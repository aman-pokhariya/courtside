// A jump with the arms up: to block or bother a shot, and to get a rebound.
// How high it goes depends on the player (their dunk rating).
import { Vector3 } from 'three';
import { PLAY_BALL_RADIUS as R } from '../../court/dribbleMotion.js';
import { sampleLine } from '../keys.js';
import { smooth, toLocal, toWorld, wrapAngle, yawTo } from '../space.js';
import { GRAVITY } from '../tuning.js';
import { lowerBall } from './jumpShot.js';

export const CROUCH = 0.13;        // seconds on the ground before take-off
const RECOVER = 0.2;
export const leapOf = ({ stats }) => 0.4 + stats.dunk * 0.0035; // metres
export const airTime = (character) => 2 * Math.sqrt((2 * leapOf(character)) / GRAVITY);

const near = new Vector3();

export function startJump(player, court) {
  const { pose, position, velocity } = player;
  const height = leapOf(player.character);
  const air = airTime(player.character);
  const land = CROUCH + air;
  const end = land + RECOVER;
  const clock = [[0, 2.98], [CROUCH, 3.2], [CROUCH + air / 2, 3.5], [land, 3.8], [end, 4.15]];
  const glide = { x: velocity.x * 0.45, z: velocity.z * 0.45 };
  let t = 0;
  let hold = 0; // how much the hands are on a ball that was caught in the air

  const update = (dt) => {
    t += dt;
    const { ball } = court;
    const caught = ball.holder === player;
    const slow = t < land ? 1 : Math.max(0, 1 - (t - land) / 0.12);
    player.velocity.set(glide.x * slow, 0, glide.z * slow);
    player.speed = Math.hypot(player.velocity.x, player.velocity.z);
    player.nudge(player.velocity.x * dt, player.velocity.z * dt);
    if (!caught) player.yaw += wrapAngle(yawTo(position, ball.position) - player.yaw) * Math.min(1, dt * 9);
    const s = Math.min(1, Math.max(0, (t - CROUCH) / air));
    player.lift = pose.lift = 4 * height * s * (1 - s);
    // The recording is of a jump shot: its follow-through fades out on landing.
    player.play('jump', sampleLine(clock, t), smooth(t / 0.1) * (1 - smooth((t - land + 0.04) / RECOVER)));

    // Arms straight up. The right hand goes for the ball when it's close.
    const up = smooth((t - 0.03) / 0.15);
    const down = 1 - smooth((t - land + 0.06) / 0.2);
    pose.rightPalm.set(-0.17, 1.5 + 0.84 * up, 0.3);
    pose.leftPalm.set(0.2, 1.45 + 0.72 * up, 0.27);
    pose.rightNormal.set(0.15, 0, 1);
    pose.leftNormal.set(-0.15, 0, 1);
    pose.rightFingers.set(0, 1, 0.05);
    pose.leftFingers.set(0.1, 1, 0.05);
    if (caught) {
      // Both hands around the ball, down to the chest while landing.
      hold = Math.min(1, hold + dt / 0.1);
      pose.ball.set(0, 2.22 - 1.0 * smooth((t - land + 0.12) / 0.28), 0.32);
      for (const [palm, normal, side] of [[pose.rightPalm, pose.rightNormal, -1], [pose.leftPalm, pose.leftNormal, 1]]) {
        palm.lerp(near.set(side * R, 0, -0.02).add(pose.ball), hold);
        normal.lerp(near.set(-side, 0, 0.1), hold);
      }
      toWorld(ball.position, pose.ball, player);
    } else {
      toLocal(near, ball.position, player);
      const away = Math.hypot(near.x + 0.17, near.z - 0.3);
      if (near.y > 1.7 && near.y < 2.6 && away < 0.6) pose.rightPalm.lerp(near, 0.7);
    }
    pose.rightGrip = pose.leftGrip = caught ? Math.min(1, up) : Math.min(up, down);
    if (t < end) return;
    player.end();
    if (caught) lowerBall(player);
  };
  player.begin('jumping', { update });
}
