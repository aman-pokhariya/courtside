// The jump shot. How it works:
//   1. startJumpShot  the ball is gathered and the meter starts to run. The green
//                     window depends on the legend's ratings and on where you
//                     stand (modes/scoring.js).
//   2. releaseShot    the timing is graded (perfect / good / early / late) and
//                     the outcome is decided right away (swish, rim-out, short...).
//   3. The throw      the ball leaves the hand and flies along an arc that SHOWS
//                     that outcome (Ball.js). The result counts when it gets there.
import { createShotPose, sampleShotGather, sampleShotRelease, SHOT_GATHER_SECONDS, SHOT_POSE_END, SHOT_RELEASE_SECONDS } from '../../court/shotMotion.js';
import { getMeterSpeed, gradeRelease, resolveShot } from '../../modes/scoring.js';
import { gameEvents } from '../../state/events.js';
import { toWorld } from '../space.js';

const METER_START = 0.04;
const FREE_THROW_JUMP = 0.2; // of a real jump: at the line they only go up on their toes
const releasePose = createShotPose();
const jumpShare = ({ charge }) => (charge.zone?.zone === 'free' ? FREE_THROW_JUMP : 1);

export const isPreparing = (player) => player.action === 'charging' || player.action === 'queued';

// ready: the ball is in the shooting hand already (after a fake or a step-back).
export function startJumpShot(player, court, zone, hoop, ready = false) {
  player.charge = { value: METER_START, direction: 1, window: court.rules.greenWindow(player, zone.zone), zone, hoop, ease: 1 };
  player.action = 'charging';
  player.gather.elapsed = ready ? SHOT_GATHER_SECONDS : 0;
  player.gather.waiting = !ready && (player.cross.active || (player.bounce > 0.16 && player.bounce < 0.88));
  player.gather.from.copy(player.dribble.ball);
  if (ready) sampleShotGather(player.pose, SHOT_GATHER_SECONDS, player.gather.from);
  player.celebration.active = false;
}

// Puts the ball back down without shooting.
export function cancelShot(player) {
  if (player.action !== 'charging') return;
  player.action = !player.gather.waiting && player.gather.elapsed > 0 ? 'lowering' : 'free';
  player.charge.value = 0;
}

// From the chest back down to the dribble.
export function lowerBall(player) {
  player.takeIn(player.hand);
  player.gather.from.copy(player.dribble.ball);
  player.gather.elapsed = SHOT_GATHER_SECONDS;
  player.action = 'lowering';
  sampleShotGather(player.pose, SHOT_GATHER_SECONDS, player.gather.from);
}

// power: where the needle was (left out: where it is now).
export function releaseShot(player, court, power = player.charge.value) {
  if (player.action !== 'charging') return null;
  const { window, zone, hoop } = player.charge;
  const grade = gradeRelease(power, window);
  const shot = { ...zone, ...resolveShot(grade, power, window), grade, power, hoopId: hoop.id, player };
  if (zone.zone === 'free' && !shot.made) shot.outcome = 'rim-out'; // never an air ball
  player.action = 'queued';
  gameEvents.emit('shot:release', { power, grade, mine: player === court.me, position: { x: player.position.x, y: 2.2 * player.heightScale, z: player.position.z } });
  court.takeShot(shot);
  return shot;
}

function throwBall(player, court, late) {
  sampleShotRelease(releasePose, SHOT_RELEASE_SECONDS);
  releasePose.lift *= jumpShare(player);
  const { lift } = player;
  player.lift = releasePose.lift;
  toWorld(court.ball.position, releasePose.ball, player);
  player.lift = lift;
  court.ball.shoot(court.ball.shot, late);
}

export function updateJumpShot(player, dt, court) {
  const { pose, gather, charge } = player;
  if (player.poseTime >= 0) {
    player.poseTime += dt;
    sampleShotRelease(pose, player.poseTime);
    pose.lift *= jumpShare(player);
    if (player.action === 'shooting' && player.poseTime >= SHOT_RELEASE_SECONDS) {
      player.action = 'free';
      throwBall(player, court, player.poseTime - SHOT_RELEASE_SECONDS);
    }
    if (player.poseTime >= SHOT_POSE_END) player.poseTime = -1;
  } else if (isPreparing(player) && !gather.waiting) {
    gather.elapsed = Math.min(SHOT_GATHER_SECONDS, gather.elapsed + dt);
    sampleShotGather(pose, gather.elapsed, gather.from);
    if (player.action === 'queued' && gather.elapsed >= SHOT_GATHER_SECONDS) {
      player.action = 'shooting';
      player.poseTime = 0;
      player.velocity.set(0, 0, 0);
    }
  } else if (player.action === 'lowering') {
    gather.elapsed = Math.max(0, gather.elapsed - dt);
    sampleShotGather(pose, gather.elapsed, gather.from);
    if (gather.elapsed === 0) player.action = 'free';
  } else player.relax();

  if (player.action !== 'charging') return;
  charge.value += charge.direction * dt * getMeterSpeed(player.character);
  if (charge.value >= 1) {
    charge.value = 1;
    charge.direction = -1;
  } else if (charge.value <= METER_START) {
    charge.value = METER_START;
    charge.direction = 1;
  }
}
