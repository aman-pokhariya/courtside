import { MathUtils, Vector3 } from 'three';
import { PLAY_BALL_RADIUS } from './dribbleMotion.js';

export const SHOT_GATHER_SECONDS = 0.29;
export const SHOT_RELEASE_SECONDS = 0.34;
export const SHOT_LAND_SECONDS = 0.61;
export const SHOT_POSE_END = 0.85;

const TAKEOFF_SECONDS = 0.14;
const JUMP_HEIGHT = 0.27;
const GATHER = new Vector3(-0.055, 1.27, 0.32);
const POCKET = new Vector3(-0.075, 1.14, 0.30);
const SET = new Vector3(-0.135, 1.70, 0.24);
const RELEASE = new Vector3(-0.17, 2.10, 0.265);
const GUIDE_READY = new Vector3(0.27, 1.05, 0.18);
const RIGHT_REST = new Vector3(-0.27, 1.0, 0.20);
const DOWN = new Vector3(0, -1, 0);
const FORWARD = new Vector3(0, 0, 1);
const GUIDE_DROP = new Vector3(0.26, 1.19, 0.22);
const GUIDE_RELAXED_FINGERS = new Vector3(0, -0.7, 0.6);

export function createShotPose() {
  return {
    ball: new Vector3(),
    rightPalm: new Vector3(), rightNormal: new Vector3(), rightFingers: new Vector3(),
    leftPalm: new Vector3(), leftNormal: new Vector3(), leftFingers: new Vector3(),
    strength: 0, rightGrip: 0, leftGrip: 0, load: 0, extension: 0, landing: 0, followThrough: 0, lift: 0,
    leads: -1, // the hand that shoots: -1 right, 1 left (only layups)
  };
}

const swap = new Vector3();
// The same with the other hand.
export function mirrorPose(pose) {
  pose.ball.x *= -1;
  for (const part of ['Palm', 'Normal', 'Fingers']) {
    const [right, left] = [pose[`right${part}`], pose[`left${part}`]];
    swap.copy(right);
    right.set(-left.x, left.y, left.z);
    left.set(-swap.x, swap.y, swap.z);
  }
  [pose.rightGrip, pose.leftGrip] = [pose.leftGrip, pose.rightGrip];
}

function placeHands(pose, rightPitch) {
  pose.rightNormal.set(0, -Math.sin(rightPitch), Math.cos(rightPitch));
  pose.rightFingers.set(0, Math.cos(rightPitch), Math.sin(rightPitch));
  pose.leftNormal.set(-1, 0.12, 0.12).normalize();
  pose.leftFingers.set(0, 1, 0.20);
  pose.rightPalm.copy(pose.ball).addScaledVector(pose.rightNormal, -PLAY_BALL_RADIUS);
  pose.leftPalm.copy(pose.ball).addScaledVector(pose.leftNormal, -PLAY_BALL_RADIUS);
}

// catchBall: where the ball is when the hands start to lift it. It comes out of
// the right hand, or out of the left one, which brings it over to the right.
export function sampleShotGather(pose, seconds, catchBall) {
  const t = MathUtils.clamp(seconds / SHOT_GATHER_SECONDS, 0, 1);
  pose.ball.copy(catchBall).lerp(GATHER, MathUtils.smoothstep(t, 0, 0.70));
  pose.ball.lerp(POCKET, MathUtils.smoothstep(t, 0.44, 1));
  placeHands(pose, MathUtils.lerp(Math.PI / 2, -0.85, MathUtils.smoothstep(t, 0.16, 0.88)));
  pose.strength = MathUtils.smoothstep(t, 0, 0.44);
  if (catchBall.x > 0.05) {
    const over = 1 - MathUtils.smoothstep(t, 0.12, 0.62); // the palm on top of the ball at first
    pose.leftNormal.lerp(DOWN, over).normalize();
    pose.leftFingers.lerp(FORWARD, over);
    pose.leftPalm.copy(pose.ball).addScaledVector(pose.leftNormal, -PLAY_BALL_RADIUS);
    pose.rightPalm.lerp(RIGHT_REST, 1 - MathUtils.smoothstep(t, 0.06, 0.5));
    pose.leftGrip = 1;
    pose.rightGrip = MathUtils.smoothstep(t, 0.04, 0.44);
  } else {
    pose.leftPalm.lerp(GUIDE_READY, 1 - MathUtils.smoothstep(t, 0.14, 0.72));
    pose.rightGrip = 1;
    pose.leftGrip = MathUtils.smoothstep(t, 0.08, 0.54);
  }
  pose.load = 0.8 * MathUtils.smoothstep(t, 0.35, 1);
  pose.extension = pose.landing = pose.followThrough = pose.lift = 0;
  return pose;
}

export function sampleShotRelease(pose, seconds) {
  const t = MathUtils.clamp(seconds, 0, SHOT_POSE_END);
  const follow = MathUtils.smoothstep(t, SHOT_RELEASE_SECONDS, 0.46);
  const recover = MathUtils.smoothstep(t, 0.53, SHOT_POSE_END);
  pose.strength = 1 - MathUtils.smoothstep(t, 0.69, SHOT_POSE_END);
  pose.rightGrip = pose.leftGrip = pose.strength;
  pose.load = 0.8 * (1 - MathUtils.smoothstep(t, 0.035, 0.19));
  pose.extension = MathUtils.smoothstep(t, 0.09, 0.29) * (1 - recover);
  pose.landing = MathUtils.smoothstep(t, SHOT_LAND_SECONDS - 0.035, SHOT_LAND_SECONDS + 0.075)
    * (1 - MathUtils.smoothstep(t, SHOT_LAND_SECONDS + 0.075, SHOT_POSE_END));
  pose.followThrough = follow * (1 - recover);
  const airtime = MathUtils.clamp((t - TAKEOFF_SECONDS) / (SHOT_LAND_SECONDS - TAKEOFF_SECONDS), 0, 1);
  pose.lift = 4 * JUMP_HEIGHT * airtime * (1 - airtime);

  pose.ball.copy(POCKET).lerp(SET, MathUtils.smoothstep(t, 0.015, 0.20));
  const push = MathUtils.clamp((t - 0.18) / (SHOT_RELEASE_SECONDS - 0.18), 0, 1);
  pose.ball.lerp(RELEASE, push ** 2 * (1.6 - 0.6 * push));
  // Stop following the ball on release. The hand stays high while the wrist
  // folds forward, then the arms lower as the player absorbs the landing.
  const pitch = MathUtils.lerp(-0.85, -0.18, MathUtils.smoothstep(t, 0.17, SHOT_RELEASE_SECONDS));
  placeHands(pose, pitch);
  const guideDrop = MathUtils.smoothstep(t, 0.30, 0.52);
  pose.leftPalm.lerp(GUIDE_DROP, guideDrop).lerp(GUIDE_READY, recover);
  pose.leftFingers.lerp(GUIDE_RELAXED_FINGERS, guideDrop);
  pose.rightPalm.y += 0.015 * follow;
  pose.rightPalm.z += 0.04 * follow;
  pose.rightPalm.lerp(RIGHT_REST, recover);
  const handPitch = pitch + 1.98 * follow;
  pose.rightNormal.set(0, -Math.sin(handPitch), Math.cos(handPitch));
  pose.rightFingers.set(0, Math.cos(handPitch), Math.sin(handPitch));
  return pose;
}

export function getShotOrigin(target, pose, playerPosition, yaw) {
  const { x, y, z } = pose.ball;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return target.set(playerPosition.x + x * cos + z * sin, playerPosition.y + y + pose.lift, playerPosition.z - x * sin + z * cos);
}
