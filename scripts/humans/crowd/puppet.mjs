// Puts a body in a pose. A pose is described the way you'd say it ("back
// leaning, hands on the thighs, looking left"); this file finds the turn of
// every bone. Arms and legs are solved backwards from where the hand or foot
// has to be (inverse kinematics), so hands really meet when somebody claps and
// feet stay on the floor, for a child as well as for a heavy man.
//
// Metres and degrees. The seat is at height 0 and the person looks along +z.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { BONES, PARENTS, boneMatrices, jointPlace } from '../../../src/game/crowd/bones.js';

export const FLOOR = -0.45; // the seats are 45 cm high
const RAD = Math.PI / 180;
const bone = Object.fromEntries(BONES.map((name, i) => [name, i]));
const V = (x, y, z) => new Vector3(x, y, z);
const turned = (yaw, pitch, roll) => new Quaternion().setFromAxisAngle(V(0, 1, 0), yaw * RAD)
  .multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), pitch * RAD))
  .multiply(new Quaternion().setFromAxisAngle(V(0, 0, 1), roll * RAD));
// The turn that brings one pair of directions onto another.
const axes = (along, side) => {
  const x = along.clone().normalize();
  const z = x.clone().cross(side).normalize();
  return new Matrix4().makeBasis(x, z.clone().cross(x), z);
};
const turnOf = (from, fromSide, to, toSide) => new Quaternion().setFromRotationMatrix(axes(to, toSide).multiply(axes(from, fromSide).transpose()));

// joints: rig.joints(shape) of makehuman.mjs; fingers: { left, right } with
// the direction of the fingers and of the palm on the unposed body.
export function createPuppet(joints, hands) {
  const rest = BONES.map((name) => V(...joints[name].head));
  const flat = Float64Array.from(rest.flatMap((p) => p.toArray()));
  const matrices = new Float64Array(BONES.length * 12);
  const turns = BONES.map(() => new Quaternion());
  const between = (a, b) => rest[bone[b]].clone().sub(rest[bone[a]]);
  const length = (a, b) => between(a, b).length();
  const sides = [
    { name: 'Left', x: 1, hand: hands.left },
    { name: 'Right', x: -1, hand: hands.right },
  ].map(({ name, x, hand }) => {
    const upper = between(`${name}Arm`, `${name}ForeArm`);
    const fore = between(`${name}ForeArm`, `${name}Hand`);
    return {
      name, x, hand: { fingers: V(...hand.fingers), palm: V(...hand.palm) }, upper, fore, hinge: upper.clone().cross(fore).normalize(),
      thigh: between(`${name}UpLeg`, `${name}Leg`), shin: between(`${name}Leg`, `${name}Foot`),
      arm: [upper.length(), fore.length()], leg: [length(`${name}UpLeg`, `${name}Leg`), length(`${name}Leg`, `${name}Foot`)],
    };
  });
  const sole = Math.min(joints.LeftToeBase.head[1], joints.LeftFoot.head[1] - 0.05) - 0.012;
  const body = {
    ankle: joints.LeftFoot.head[1] - sole, // height of the ankle above the ground
    arm: sides[0].arm[0] + sides[0].arm[1],
    stand: rest[bone.Hips].y - sole, // height of the hips when standing
    hipDrop: rest[bone.Hips].y - rest[bone.LeftUpLeg].y,
    thigh: 0.075, // set by the builder: how thick the thigh is on top,
    seat: 0.1, //    how high the hip joints are above the seat,
    back: 0.13, //   and how far in front of the backrest
  };

  const place = (name) => V(...jointPlace(flat, matrices, bone[name]));
  const refresh = (hips) => boneMatrices(flat, Float64Array.from(turns.flatMap((q) => q.toArray())), hips.toArray(), matrices);

  // Two bones that have to reach a target; `pole` says where the joint
  // between them points. Returns the directions of both.
  function reach(from, target, [a, b], pole) {
    const way = target.clone().sub(from);
    const far = Math.min((a + b) * 0.999, Math.max(Math.abs(a - b) * 1.02, way.length()));
    way.normalize();
    const cos = (a * a + far * far - b * b) / (2 * a * far);
    const out = pole.clone().addScaledVector(way, -pole.dot(way)).normalize();
    const first = way.clone().multiplyScalar(cos).addScaledVector(out, Math.sqrt(Math.max(0, 1 - cos * cos)));
    const second = from.clone().addScaledVector(way, far).sub(from.clone().addScaledVector(first, a)).normalize();
    return [first, second, out];
  }

  function legs(spec, hips) {
    for (const side of sides) {
      const foot = side.x > 0 ? spec.left : spec.right;
      const hip = place(`${side.name}UpLeg`);
      const heel = body.ankle + (foot.tiptoe ?? 0) * 0.11;
      const target = V(side.x * foot.foot[0], FLOOR + heel + (foot.foot[2] ?? 0), foot.foot[1]);
      const pole = V(side.x * (foot.knee ?? 0.25), 0.5, 1);
      let [thigh, shin] = reach(hip, target, side.leg, pole);
      // Short legs don't reach the floor: the thigh lies on the seat and the
      // shin hangs down.
      const dangling = spec.stand < 0.05 && thigh.y < -0.32;
      if (dangling) {
        thigh = V(side.x * 0.16, -0.12, 1).normalize();
        shin = V(0, -1, 0.12).normalize();
      }
      const forward = V(0, 0, 1);
      const bend = thigh.clone().cross(shin);
      const hinge = bend.length() > 0.08 ? bend.normalize().negate() : V(-1, 0, 0);
      if (hinge.x > 0) hinge.negate();
      turns[bone[`${side.name}UpLeg`]].copy(turnOf(side.thigh, side.thigh.clone().cross(forward).normalize(), thigh, hinge));
      turns[bone[`${side.name}Leg`]].copy(turnOf(side.shin, side.shin.clone().cross(forward).normalize(), shin, hinge));
      turns[bone[`${side.name}Foot`]].copy(turned(side.x * (foot.toes ?? 9), dangling ? 16 : (foot.tiptoe ?? 0) * 48, 0));
    }
    refresh(hips);
  }

  function arms(spec, hips) {
    const chest = turns[bone.Spine2];
    const middle = place('LeftArm').add(place('RightArm')).multiplyScalar(0.5);
    for (const side of sides) {
      const hand = side.x > 0 ? spec.left : spec.right;
      const out = (v) => V(v[0] * side.x, v[1], v[2]);
      const raise = hand.raise ?? 0; // the shoulder goes up with the arm
      turns[bone[`${side.name}Shoulder`]].copy(chest).multiply(turned(0, 0, side.x * raise));
      refresh(hips);
      // In front of the chest ...
      const free = out(hand.at).multiplyScalar(body.arm).applyQuaternion(chest).add(middle);
      const fingers = out(hand.fingers).normalize().applyQuaternion(chest);
      const palm = out(hand.palm).normalize().applyQuaternion(chest);
      // ... or resting on a thigh.
      if (hand.thigh > 0) {
        const other = (hand.other ? -1 : 1) * side.x > 0 ? 'Left' : 'Right';
        const knee = place(`${other}Leg`);
        const hip = place(`${other}UpLeg`);
        const along = knee.clone().sub(hip).normalize();
        const up = V(0, 1, 0).addScaledVector(along, -along.y).normalize();
        const across = up.clone().cross(along);
        const spot = hip.lerp(knee, hand.along ?? 0.72).addScaledVector(up, body.thigh + 0.034).addScaledVector(across, (hand.aside ?? 0) * side.x);
        const resting = along.clone().addScaledVector(across, (hand.inward ?? -0.35) * side.x).normalize();
        free.lerp(spot.addScaledVector(resting, -0.085), hand.thigh);
        fingers.lerp(resting, hand.thigh).normalize();
        palm.lerp(up.negate(), hand.thigh).normalize();
      }
      const shoulder = place(`${side.name}Arm`);
      const pole = out(hand.elbow).applyQuaternion(chest);
      const [upper, fore] = reach(shoulder, free, side.arm, pole);
      const bend = upper.clone().cross(fore);
      const hinge = bend.length() > 0.05 ? bend.normalize() : upper.clone().cross(pole).negate().normalize();
      turns[bone[`${side.name}Arm`]].copy(turnOf(side.upper, side.hinge, upper, hinge));
      const forearm = turns[bone[`${side.name}ForeArm`]].copy(turnOf(side.fore, side.hinge, fore, hinge));
      const wrist = turnOf(side.hand.fingers, side.hand.palm, fingers, palm);
      const follow = hand.follow ?? 0; // 1 = the hand simply continues the forearm
      wrist.slerp(forearm, follow);
      turns[bone[`${side.name}Hand`]].copy(wrist);
      // Half of the hand's twist happens in the forearm, like in a real one.
      const twist = forearm.clone().invert().multiply(wrist);
      const axis = side.fore.clone().normalize();
      const amount = V(twist.x, twist.y, twist.z).dot(axis);
      const half = new Quaternion(axis.x * amount, axis.y * amount, axis.z * amount, twist.w).normalize();
      forearm.multiply(new Quaternion().slerp(half, 0.5));
    }
    refresh(hips);
  }

  // spec: { stand 0..1, hips: [x, y, z], torso: four angles, neck, head, yaw,
  //         headYaw, roll, headRoll, left: hand + foot, right: hand + foot }
  function pose(spec) {
    const { stand } = spec;
    const [p0, p1, p2, p3] = spec.torso;
    const yaw = spec.yaw ?? 0;
    const roll = spec.roll ?? 0;
    turns[bone.Hips].copy(turned(yaw * 0.15 * (1 + stand), p0, roll * 0.25));
    turns[bone.Spine].copy(turned(yaw * 0.4, p1, roll * 0.6));
    turns[bone.Spine1].copy(turned(yaw * 0.75, p2, roll * 0.9));
    turns[bone.Spine2].copy(turned(yaw, p3, roll));
    const headYaw = yaw + (spec.headYaw ?? 0);
    turns[bone.Neck].copy(turned((yaw + headYaw) / 2, spec.neck, (roll + (spec.headRoll ?? 0)) / 2));
    turns[bone.Head].copy(turned(headYaw, spec.head, spec.headRoll ?? 0));
    const [dx, dy, dz] = spec.hips ?? [0, 0, 0];
    // Sitting: the bottom rests on the seat, against the backrest.
    const hips = V(
      dx,
      (1 - stand) * (body.seat + body.hipDrop) + stand * (FLOOR + body.stand) + dy,
      (1 - stand) * (-0.235 + body.back) + stand * 0.31 + dz,
    );
    refresh(hips);
    legs(spec, hips);
    arms(spec, hips);
    return { turns: turns.map((q) => q.clone()), hips, matrices: matrices.slice() };
  }
  return { body, joints: flat, pose, place, parents: PARENTS };
}
