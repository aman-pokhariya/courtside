import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { AVATAR_REST } from '../characters/bodyBuild.js';
import { createLimbReach } from './dribbleRig.js';

const FORWARD = new Vector3(0, 0, 1);
const UP = new Vector3(0, 1, 0);
const FINGER_NAMES = ['Index', 'Middle', 'Ring', 'Pinky'];

function getArm(scene, side) {
  const shoulder = scene.getObjectByName(`${side}Arm`);
  const elbow = scene.getObjectByName(`${side}ForeArm`);
  const hand = scene.getObjectByName(`${side}Hand`);
  if (!shoulder || !elbow || !hand) return null;

  const fingers = FINGER_NAMES.flatMap((name) => [1, 2].map((joint) => {
    const bone = scene.getObjectByName(`${side}Hand${name}${joint}`);
    return bone ? { bone, rest: bone.quaternion.clone(), joint } : null;
  })).filter(Boolean);
  return {
    shoulder, elbow, hand, fingers,
    reach: createLimbReach(shoulder, elbow, hand),
    palmOffset: new Vector3(side === 'Right' ? 0.005 : -0.005, 0.06, 0.011),
  };
}

function getLeg(scene, side, restFrame) {
  const thigh = scene.getObjectByName(`${side}UpLeg`);
  const shin = scene.getObjectByName(`${side}Leg`);
  const foot = scene.getObjectByName(`${side}Foot`);
  if (!thigh || !shin || !foot) return null;

  return {
    thigh, shin, foot,
    reach: createLimbReach(thigh, shin, foot),
    floorHeight: restFrame.height(foot),
    restRotation: foot.getWorldQuaternion(new Quaternion()).premultiply(restFrame.inverseRotation),
    stance: side === 'Right' ? new Vector3(-0.145, 0, 0.075) : new Vector3(0.145, 0, -0.065),
  };
}

// body: where its soles and its crown are, in the rest pose.
export function createShotRig(scene, body = AVATAR_REST) {
  const hips = scene.getObjectByName('Hips');
  const spine = scene.getObjectByName('Spine');
  const neck = scene.getObjectByName('Neck');
  const right = getArm(scene, 'Right');
  const left = getArm(scene, 'Left');
  if (!hips || !spine || !neck || !right || !left) return null;

  // Calibrate ankle and hip heights against the shoe soles. The actor is
  // normalized to 1.88 m before playing an animation.
  scene.updateWorldMatrix(true, true);
  const restFrame = {
    inverseRotation: scene.getWorldQuaternion(new Quaternion()).invert(),
    height: (joint) => (joint.getWorldPosition(new Vector3()).y - body.bottom) * 1.88 / (body.top - body.bottom),
  };
  const hipHeight = restFrame.height(hips);
  const rightLeg = getLeg(scene, 'Right', restFrame);
  const leftLeg = getLeg(scene, 'Left', restFrame);
  if (!rightLeg || !leftLeg) return null;

  const baseHips = new Vector3();
  const hipRest = hips.quaternion.clone();
  const spineRest = spine.quaternion.clone();
  const neckRest = neck.quaternion.clone();
  const arms = [right, left];
  const legs = [rightLeg, leftLeg];
  const joints = [
    hips, spine, neck,
    ...arms.flatMap(({ shoulder, elbow, hand, fingers }) => [shoulder, elbow, hand, ...fingers.map(({ bone }) => bone)]),
    ...legs.flatMap(({ thigh, shin, foot }) => [thigh, shin, foot]),
  ].map((joint) => ({ joint, base: new Quaternion() }));
  let posed = false;

  const actorRotation = new Quaternion();
  const rotation = new Quaternion();
  const parentRotation = new Quaternion();
  const deltaRotation = new Quaternion();
  const axes = new Matrix4();
  const euler = new Euler();
  const target = new Vector3();
  const pole = new Vector3();
  const scale = new Vector3();
  const palmOffset = new Vector3();
  const fingerAxis = new Vector3();
  const palmAxis = new Vector3();
  const sideAxis = new Vector3();

  function rotateTorso(joint, rest, x, y, z, strength) {
    rotation.setFromEuler(euler.set(x, y, z)).multiply(rest);
    joint.quaternion.slerp(rotation, strength);
  }

  function positionFoot(actor, leg, toePitch, strength) {
    target.copy(leg.stance);
    // As the heels rise, the ankle pivots around the toe instead of pushing
    // the toe through the floor. Root translation animates the actual jump.
    target.y = leg.floorHeight + Math.sin(toePitch) * 0.15;
    target.z += (1 - Math.cos(toePitch)) * 0.15;
    actor.localToWorld(target);
    pole.set(leg.stance.x * 0.34, 0, 1).applyQuaternion(actorRotation);
    leg.reach(target, pole, strength);

    rotation.setFromEuler(euler.set(toePitch, Math.sign(leg.stance.x) * 0.04, 0));
    rotation.multiply(leg.restRotation).premultiply(actorRotation);
    leg.shin.getWorldQuaternion(parentRotation).invert();
    leg.foot.quaternion.slerp(rotation.premultiply(parentRotation), strength);
  }

  function positionHand(actor, arm, palm, normal, fingers, side, pose, strength) {
    if (strength < 1e-4) return;
    // The GLB's +Y hand axis runs toward the fingertips and +Z faces the
    // palm. Build an orthonormal frame so the hand turns with the grip.
    palmAxis.copy(normal).normalize();
    fingerAxis.copy(fingers).addScaledVector(palmAxis, -fingers.dot(palmAxis));
    if (fingerAxis.lengthSq() < 1e-6) {
      const axis = Math.abs(palmAxis.y) > 0.9 ? FORWARD : UP;
      fingerAxis.copy(axis).addScaledVector(palmAxis, -axis.dot(palmAxis));
    }
    fingerAxis.normalize();
    sideAxis.crossVectors(fingerAxis, palmAxis);
    rotation.setFromRotationMatrix(axes.makeBasis(sideAxis, fingerAxis, palmAxis)).premultiply(actorRotation);

    arm.hand.getWorldScale(scale);
    palmOffset.copy(arm.palmOffset).multiply(scale).applyQuaternion(rotation);
    actor.localToWorld(target.copy(palm)).sub(palmOffset);
    const shoots = side === (pose.leads ?? -1);
    if (shoots) pole.set(0.18 * side, -0.86, 0.28 + 0.32 * pose.extension);
    else pole.set(0.81 * side, -0.53, 0.07);
    arm.reach(target, pole.applyQuaternion(actorRotation), strength);
    arm.elbow.getWorldQuaternion(parentRotation).invert();
    arm.hand.quaternion.slerp(rotation.premultiply(parentRotation), strength);

    for (const { bone, rest, joint } of arm.fingers) {
      const curl = shoots ? 0.18 + 0.34 * pose.followThrough : 0.18 - 0.10 * pose.followThrough;
      deltaRotation.setFromEuler(euler.set(curl * (joint === 1 ? 0.75 : 1), 0, 0));
      bone.quaternion.slerp(rotation.copy(rest).multiply(deltaRotation), strength);
    }
  }

  return {
    restore() {
      if (!posed) return;
      hips.position.copy(baseHips);
      for (const { joint, base } of joints) joint.quaternion.copy(base);
      posed = false;
    },
    apply(actor, pose) {
      const { strength, rightGrip = strength, leftGrip = strength, load, extension, landing, followThrough } = pose;
      if (Math.max(strength, rightGrip, leftGrip) < 1e-4) return;
      baseHips.copy(hips.position);
      for (const { joint, base } of joints) base.copy(joint.quaternion);
      posed = true;

      actor.getWorldQuaternion(actorRotation);
      if (strength >= 1e-4) {
        target.set(-0.014, hipHeight - 0.045 - 0.105 * load + 0.042 * extension - 0.095 * landing, -0.047 * load + 0.016 * extension);
        hips.parent.worldToLocal(actor.localToWorld(target));
        hips.position.lerp(target, strength);

        rotateTorso(hips, hipRest, 0.08 * load - 0.045 * extension, 0.10, 0.015, strength);
        rotateTorso(spine, spineRest, 0.052 + 0.19 * load - 0.148 * extension + 0.12 * landing, -0.075, -0.045 * extension, strength);
        rotateTorso(neck, neckRest, -0.09 - 0.18 * load - 0.14 * followThrough, -0.02, 0, strength);

        const toePitch = 0.17 * extension * (1 - landing);
        for (const leg of legs) positionFoot(actor, leg, toePitch, strength);
      }
      positionHand(actor, right, pose.rightPalm, pose.rightNormal, pose.rightFingers, -1, pose, rightGrip);
      positionHand(actor, left, pose.leftPalm, pose.leftNormal, pose.leftFingers, 1, pose, leftGrip);
    },
  };
}
