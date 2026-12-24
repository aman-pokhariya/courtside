// The step-back: a quick hop away from the hoop (or to the side you steer to),
// which gives room to shoot. With the shoot button held it goes straight on
// into the shot.
import { Vector3 } from 'three';
import { pushOut } from '../../court/obstacles.js';
import { sampleShotGather, SHOT_GATHER_SECONDS } from '../../court/shotMotion.js';
import { gameEvents } from '../../state/events.js';
import { live } from '../../state/live.js';
import { clamp, rimPoint, smooth, toLocal, toWorld, wrapAngle, yawTo } from '../space.js';
import { PLAYER_RADIUS } from '../tuning.js';

const SECONDS = 0.44;
const LENGTH = 1.9;    // metres
const HOP = 0.1;       // how high

export function startStepBack(player, court) {
  const { position, pose, wish } = player;
  const rim = rimPoint(court.rules.hoopFor(player));
  const away = Math.hypot(position.x - rim.x, position.z - rim.z) || 1;
  const back = { x: (position.x - rim.x) / away, z: (position.z - rim.z) / away };
  // Steering sideways turns it into a side step.
  const side = clamp(wish.x * back.z - wish.z * back.x, -1, 1);
  const turn = Math.abs(side) > 0.35 ? side * 1.05 : 0; // radians
  const go = { x: back.x * Math.cos(turn) + back.z * Math.sin(turn), z: back.z * Math.cos(turn) - back.x * Math.sin(turn) };
  const from = toLocal(new Vector3(), court.ball.position, player);
  const start = position.clone();
  const length = LENGTH * player.speedFactor;
  let t = 0;
  const update = (dt) => {
    t += dt;
    const share = smooth(clamp((t + 0.06) / (SECONDS + 0.06), 0, 1));
    position.x = clamp(start.x + go.x * length * share, player.area.minX, player.area.maxX);
    position.z = clamp(start.z + go.z * length * share, player.area.minZ, player.area.maxZ);
    pushOut(position, PLAYER_RADIUS, live.obstacles);
    player.velocity.set(0, 0, 0);
    player.speed = 0;
    player.yaw += wrapAngle(yawTo(position, rim) - player.yaw) * Math.min(1, dt * 18);
    sampleShotGather(pose, Math.min(1, t / (SECONDS * 0.85)) * SHOT_GATHER_SECONDS, from);
    const air = clamp((t - 0.07) / (SECONDS - 0.13), 0, 1);
    pose.lift = 4 * HOP * air * (1 - air);
    player.lift = pose.lift;
    toWorld(court.ball.position, pose.ball, player);
    if (t < SECONDS) return;
    player.lift = pose.lift = 0;
    player.end();
    court.goOn(player);
  };
  gameEvents.emit('shoe:squeak');
  player.begin('stepping back', { update });
}
