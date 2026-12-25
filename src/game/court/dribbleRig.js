import { Euler, MathUtils, Quaternion, Vector3 } from 'three';

// Aim a joint in world space while keeping its local rest translation intact.
function createJointAim(joint) {
  const origin = new Vector3();
  const currentDirection = new Vector3();
  const desiredDirection = new Vector3();
  const rotation = new Quaternion();
  const aim = new Quaternion();
  return (child, destination, weight) => {
    joint.getWorldPosition(origin);
    child.getWorldPosition(currentDirection).sub(origin).normalize();
    desiredDirection.subVectors(destination, origin).normalize();
    joint.getWorldQuaternion(rotation);
    aim.setFromUnitVectors(currentDirection, desiredDirection).multiply(rotation);
    joint.parent.getWorldQuaternion(rotation).invert();
    joint.quaternion.slerp(aim.premultiply(rotation), weight);
  };
}

// Solve elbow/knee placement from the two bone lengths and a preferred bend
// direction. Keeping a small bend at maximum reach prevents a locked joint.
export function createLimbReach(upper, lower, end) {
  const start = new Vector3();
  const middle = new Vector3();
  const tip = new Vector3();
  const direction = new Vector3();
  const bend = new Vector3();
  const jointTarget = new Vector3();
  const endTarget = new Vector3();
  const aimUpper = createJointAim(upper);
  const aimLower = createJointAim(lower);

  return (target, pole, weight = 1) => {
    upper.getWorldPosition(start);
    lower.getWorldPosition(middle);
    end.getWorldPosition(tip);
    const upperLength = start.distanceTo(middle);
    const lowerLength = middle.distanceTo(tip);
    direction.subVectors(target, start);
    const distance = direction.length();
    if (distance < 1e-5 || upperLength < 1e-5 || lowerLength < 1e-5) return;

    direction.divideScalar(distance);
    bend.copy(pole).addScaledVector(direction, -pole.dot(direction));
    if (bend.lengthSq() < 1e-6) {
      bend.subVectors(middle, start);
      bend.addScaledVector(direction, -bend.dot(direction));
    }
    bend.normalize();
    const reach = MathUtils.clamp(distance, Math.abs(upperLength - lowerLength) + 0.002, upperLength + lowerLength - 0.002);
    const along = (upperLength ** 2 - lowerLength ** 2 + reach ** 2) / (2 * reach);
    const offset = Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2));
    jointTarget.copy(start).addScaledVector(direction, along).addScaledVector(bend, offset);
    endTarget.copy(start).addScaledVector(direction, reach);
    aimUpper(lower, jointTarget, weight);
    aimLower(end, endTarget, weight);
  };
}

export function createDribbleRig(scene) {
  const bone = (name) => scene.getObjectByName(name);
  const hips = bone('Hips');
  const spine = bone('Spine');
  const neck = bone('Neck');
  // side: -1 = right, 1 = left (x in player space)
  const arms = [['Right', -1], ['Left', 1]].map(([name, side]) => {
    const [upper, forearm, hand] = [bone(`${name}Arm`), bone(`${name}ForeArm`), bone(`${name}Hand`)];
    if (!upper || !forearm || !hand) return null;
    return { side, upper, forearm, hand, reach: createLimbReach(upper, forearm, hand), palmOffset: new Vector3(-0.005 * side, 0.06, 0.011) };
  });
  if (![hips, spine, neck, ...arms].every(Boolean)) return null;

  const legs = ['Left', 'Right'].map((side) => {
    const thigh = bone(`${side}UpLeg`);
    const shin = bone(`${side}Leg`);
    const ankle = bone(`${side}Foot`);
    if (!thigh || !shin || !ankle) return null;
    return {
      thigh, shin, ankle,
      reach: createLimbReach(thigh, shin, ankle),
      footPosition: new Vector3(), footRotation: new Quaternion(), pole: new Vector3(),
    };
  }).filter(Boolean);
  const rotations = [spine, neck, ...arms.flatMap(({ upper, forearm, hand }) => [upper, forearm, hand]), ...legs.flatMap(({ thigh, shin, ankle }) => [thigh, shin, ankle])]
    .map((joint) => ({ joint, base: new Quaternion() }));
  let baseHipY = 0;
  let posing = false;

  const actorRotation = new Quaternion();
  const desiredRotation = new Quaternion();
  const parentRotation = new Quaternion();
  const euler = new Euler();
  const forward = new Vector3();
  const position = new Vector3();
  const scale = new Vector3();
  const target = new Vector3();
  const armPole = new Vector3();

  return {
    // Restore the raw pose before the mixer runs. If it skips an unchanged
    // track, the previous frame's procedural rotations must not accumulate.
    restore() {
      if (!posing) return;
      hips.position.y = baseHipY;
      for (const { joint, base } of rotations) joint.quaternion.copy(base);
      posing = false;
    },
    apply(actor, sample, speed, weight) {
      if (weight < 1e-4) return;
      baseHipY = hips.position.y;
      for (const { joint, base } of rotations) base.copy(joint.quaternion);
      posing = true;

      actor.getWorldQuaternion(actorRotation);
      forward.set(0, 0, 1).applyQuaternion(actorRotation);
      const effort = MathUtils.clamp(speed / 8.6, 0, 1);
      const { dip, side } = sample;

      for (const leg of legs) {
        leg.ankle.getWorldPosition(leg.footPosition);
        leg.ankle.getWorldQuaternion(leg.footRotation);
        leg.shin.getWorldPosition(leg.pole).sub(leg.thigh.getWorldPosition(position));
        leg.pole.addScaledVector(forward, 0.06 * weight);
      }
      if (legs.length === 2) {
        // Settle into the dribble while leaving each foot at its mocap position.
        // crouch is in body-relative metres (a 1.88 m player); scaling the actor
        // for taller legends must scale the crouch too, so divide by the hips'
        // world scale and multiply by the actor's own scale.
        hips.getWorldScale(scale);
        const actorScale = actor.getWorldScale(position).y;
        const crouch = MathUtils.lerp(0.045, 0.027, effort) + 0.008 * dip;
        hips.position.y -= crouch * weight * actorScale / scale.y;
        for (const leg of legs) {
          leg.reach(leg.footPosition, leg.pole);
          leg.shin.getWorldQuaternion(parentRotation).invert();
          leg.ankle.quaternion.copy(parentRotation.multiply(leg.footRotation));
        }
      }

      // Let the running animation carry momentum. The bounce adds a small
      // shoulder shift while the head stays up to look down court.
      const lean = MathUtils.lerp(0.15, 0.065, effort) + 0.028 * dip;
      spine.quaternion.premultiply(desiredRotation.setFromEuler(euler.set(lean * weight, (0.025 + 0.018 * dip) * side * weight, (-0.02 - 0.014 * dip) * side * weight)));
      neck.quaternion.premultiply(desiredRotation.setFromEuler(euler.set(-0.58 * lean * weight, 0, 0)));

      for (const arm of arms) {
        const { palm, hold, flex, roll } = arm.side < 0 ? sample.right : sample.left;
        if (hold < 1) {
          // The free arm still swings with the gait, but stays bent and near enough
          // to the front of the body to steady the player during each bounce.
          actor.localToWorld(target.set(arm.side * (0.31 + 0.035 * effort), 1.06 + 0.08 * effort, 0.13 + 0.06 * effort));
          armPole.set(0.6 * arm.side, -0.7, -0.3).applyQuaternion(actorRotation);
          arm.reach(target, armPole, weight * (0.34 + 0.12 * effort) * (1 - hold));
        }
        if (hold <= 0) continue;
        // The avatar's +Y hand axis points toward the fingertips and +Z faces
        // the palm. Turn the fingers forward and the palm down over the ball.
        desiredRotation.setFromEuler(euler.set(Math.PI / 2 + 0.19 * flex, -arm.side * roll, 0.09 * arm.side)).premultiply(actorRotation);
        arm.hand.getWorldScale(scale);
        position.copy(arm.palmOffset).multiply(scale).applyQuaternion(desiredRotation);
        actor.localToWorld(target.copy(palm)).sub(position);
        armPole.set(0.27 * arm.side, -0.8, -0.38).applyQuaternion(actorRotation);
        arm.reach(target, armPole, weight * hold);
        arm.forearm.getWorldQuaternion(parentRotation).invert();
        arm.hand.quaternion.slerp(desiredRotation.premultiply(parentRotation), weight * hold);
      }
    },
  };
}
