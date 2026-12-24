// A chest pass to a teammate: both hands bring the ball to the chest and push it out.
import { Vector3 } from 'three';
import { PLAY_BALL_RADIUS as R } from '../../court/dribbleMotion.js';
import { smooth, toLocal, toWorld, wrapAngle, yawTo } from '../space.js';

const GATHER = 0.12;
const RELEASE = 0.2;
const END = 0.42;
const CHEST = new Vector3(0, 1.28, 0.27);
const REACH = 0.34; // metres that the arms push it forward

const hand = new Vector3();

export function startPass(player, court, to) {
  const { pose, position, velocity } = player;
  const from = toLocal(new Vector3(), court.ball.position, player);
  let t = 0;
  let thrown = false;
  const update = (dt) => {
    t += dt;
    velocity.multiplyScalar(Math.max(0, 1 - 4.5 * dt));
    player.speed = velocity.length();
    player.nudge(velocity.x * dt, velocity.z * dt);
    player.yaw += wrapAngle(yawTo(position, to.position) - player.yaw) * Math.min(1, dt * 19);
    const push = smooth((t - GATHER * 0.8) / (RELEASE - GATHER * 0.8));
    const gone = smooth((t - RELEASE - 0.07) / 0.13);
    pose.ball.copy(from).lerp(CHEST, smooth(t / GATHER));
    pose.ball.z += REACH * push;
    // Behind the ball at first, open toward the teammate at the end.
    pose.rightPalm.copy(pose.ball).add(hand.set(-R * 0.82, 0, -R * 0.55));
    pose.leftPalm.copy(pose.ball).add(hand.set(R * 0.82, 0, -R * 0.55));
    pose.rightNormal.set(0.7, 0, 0.7);
    pose.leftNormal.set(-0.7, 0, 0.7);
    pose.rightFingers.set(0.1, 0.8, 0.6 + push);
    pose.leftFingers.set(-0.1, 0.8, 0.6 + push);
    pose.rightGrip = pose.leftGrip = smooth(t / 0.08) * (1 - gone);
    if (!thrown) {
      toWorld(court.ball.position, pose.ball, player);
      if (t >= RELEASE) {
        thrown = true;
        court.throwPass(player, to);
      }
    }
    if (t >= END) player.end();
  };
  player.begin('passing', { update });
}
