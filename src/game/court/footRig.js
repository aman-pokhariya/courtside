// Keeps the shoes out of the floor. Where one move blends into the next, or a
// recording meets longer legs, a foot can end up a few centimetres too low. Then
// the foot goes up just as it is, and the knee bends a little more.
import { MathUtils, Quaternion, Vector3 } from 'three';
import { createLimbReach } from './dribbleRig.js';

const SINK = 0.004; // m: this deep is fine, so that nobody seems to float
// Ways to turn a foot, in degrees: toes down (or up), and onto one of its sides.
const TILTS = [-60, -30, 0, 30, 60, 90];
const ROLLS = [-25, 0, 25];

// The numbers of the points of a shoe that can touch the floor first, however
// the foot is turned. The toes bend, so the front and the back of a shoe count
// separately. All players have the same shoes, so this is done once.
const found = new WeakMap(); // geometry -> { Left, Right }
function findTouching({ skeleton, geometry }, side) {
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const heaviest = (i) => [0, 1, 2, 3].reduce((a, b) => (skinWeight.getComponent(i, b) > skinWeight.getComponent(i, a) ? b : a));
  const boneOf = (i) => skeleton.bones[skinIndex.getComponent(i, heaviest(i))].name;
  const all = [...Array(position.count).keys()];
  const lowest = new Set();
  for (const part of [all.filter((i) => boneOf(i) === `${side}Foot`), all.filter((i) => boneOf(i).startsWith(`${side}Toe`))]) {
    for (const tilt of TILTS.map(MathUtils.degToRad)) {
      for (const roll of ROLLS.map(MathUtils.degToRad)) {
        const down = [Math.sin(roll) * Math.cos(tilt), -Math.cos(roll) * Math.cos(tilt), Math.sin(tilt)];
        const depth = (i) => position.getX(i) * down[0] + position.getY(i) * down[1] + position.getZ(i) * down[2];
        lowest.add(part.reduce((a, b) => (depth(b) > depth(a) ? b : a)));
      }
    }
  }
  return [...lowest];
}

// For each of them: the bones that move it, and where it is as seen from them.
function touchingPoints(mesh, side) {
  const { skeleton, bindMatrix, geometry } = mesh;
  const { position, skinIndex, skinWeight } = geometry.attributes;
  if (!found.has(geometry)) found.set(geometry, { Left: findTouching(mesh, 'Left'), Right: findTouching(mesh, 'Right') });
  return found.get(geometry)[side].map((i) => [0, 1, 2, 3].filter((k) => skinWeight.getComponent(i, k) > 0).map((k) => {
    const bone = skinIndex.getComponent(i, k);
    const from = new Vector3().fromBufferAttribute(position, i).applyMatrix4(bindMatrix).applyMatrix4(skeleton.boneInverses[bone]);
    return { bone: skeleton.bones[bone], weight: skinWeight.getComponent(i, k), from };
  }));
}

// shoes: the skinned mesh of both shoes
export function createFootRig(scene, shoes) {
  const legs = ['Left', 'Right'].map((side) => {
    const [thigh, shin, foot] = ['UpLeg', 'Leg', 'Foot'].map((name) => scene.getObjectByName(side + name));
    return { thigh, shin, foot, reach: createLimbReach(thigh, shin, foot), points: touchingPoints(shoes, side) };
  });
  const joints = legs.flatMap(({ thigh, shin, foot }) => [thigh, shin, foot]).map((joint) => ({ joint, base: new Quaternion() }));
  let posed = false;

  const point = new Vector3();
  const target = new Vector3();
  const knee = new Vector3();
  const forward = new Vector3();
  const turn = new Quaternion();
  const parentTurn = new Quaternion();

  function lowestPoint({ thigh, points }) {
    thigh.updateWorldMatrix(true, true);
    let lowest = Infinity;
    for (const bones of points) {
      let y = 0;
      for (const { bone, weight, from } of bones) y += weight * point.copy(from).applyMatrix4(bone.matrixWorld).y;
      lowest = Math.min(lowest, y);
    }
    return lowest;
  }

  return {
    restore() {
      if (!posed) return;
      for (const { joint, base } of joints) joint.quaternion.copy(base);
      posed = false;
    },
    // After everything else that moves the legs. actor: the group of the player,
    // it stands on (or jumps from) the floor of its parent.
    apply(actor) {
      for (const { joint, base } of joints) base.copy(joint.quaternion);
      posed = true;
      const floor = actor.parent ? actor.parent.getWorldPosition(point).y : 0;
      for (const leg of legs) {
        const up = floor - SINK - lowestPoint(leg);
        if (up <= 0) continue;
        const { thigh, shin, foot, reach } = leg;
        foot.getWorldPosition(target).y += up;
        foot.getWorldQuaternion(turn);
        // The knee keeps pointing the way it does. A straight leg bends forward.
        forward.set(0, 0, 0.06).applyQuaternion(actor.getWorldQuaternion(parentTurn));
        shin.getWorldPosition(knee).sub(thigh.getWorldPosition(point)).add(forward);
        reach(target, knee);
        foot.quaternion.copy(shin.getWorldQuaternion(parentTurn).invert().multiply(turn));
      }
    },
  };
}
