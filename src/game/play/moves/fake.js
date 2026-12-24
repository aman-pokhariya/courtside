// The pump fake: the ball goes up as if to shoot, and comes back down. With the
// shoot button held it goes straight on into the shot.
import { Vector3 } from 'three';
import { sampleShotGather, sampleShotRelease, SHOT_GATHER_SECONDS } from '../../court/shotMotion.js';
import { rimPoint, toLocal, toWorld, wrapAngle, yawTo } from '../space.js';
import { DECEL } from '../tuning.js';

const GATHER = 0.15;    // the ball comes to the chest
const UP = 0.32;        // ... and up to the forehead
const DOWN = 0.42;      // waits there until now
const END = 0.6;
const HIGHEST = 0.2;    // how far into the real shot it goes (just before the push)

export function startFake(player, court) {
  const { pose } = player;
  const rim = rimPoint(court.rules.hoopFor(player));
  const from = toLocal(new Vector3(), court.ball.position, player);
  let t = 0;
  const update = (dt) => {
    t += dt;
    player.velocity.multiplyScalar(Math.max(0, 1 - DECEL * dt));
    player.nudge(player.velocity.x * dt, player.velocity.z * dt);
    player.speed = player.velocity.length();
    player.yaw += wrapAngle(yawTo(player.position, rim) - player.yaw) * Math.min(1, dt * 16);
    if (t < GATHER) sampleShotGather(pose, (t / GATHER) * SHOT_GATHER_SECONDS, from);
    else if (t < UP) sampleShotRelease(pose, ((t - GATHER) / (UP - GATHER)) * HIGHEST);
    else if (t < DOWN) sampleShotRelease(pose, HIGHEST);
    else sampleShotRelease(pose, HIGHEST * Math.max(0, 1 - (t - DOWN) / (END - DOWN)));
    pose.lift = 0;
    toWorld(court.ball.position, pose.ball, player);
    if (t < END) return;
    player.end();
    court.goOn(player);
  };
  player.begin('faking', { update });
}
