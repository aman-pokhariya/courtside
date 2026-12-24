// Fits a MakeHuman body (scripts/humans) onto the game's own skeleton.
//
// Both bodies rest in an "A" pose, but their joints sit in slightly different
// places. For every bone we work out how that piece of the body has to be
// moved, turned and stretched to land on the game's bone, and store it in the
// bone's inverse matrix. Every animation, dribble and shot then just works:
// the GPU skins the new body with the bones the game already has.
import * as THREE from 'three';

// bone -> the joint its length is measured to
const CHILD = {
  LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', LeftFoot: 'LeftToeBase',
};
for (const finger of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
  for (let i = 1; i <= 3; i += 1) CHILD[`LeftHand${finger}${i}`] = `LeftHand${finger}${i + 1}`;
}
for (const [bone, child] of Object.entries(CHILD)) CHILD[bone.replace('Left', 'Right')] = child.replace('Left', 'Right');

const PARENT = (name) => {
  const side = name.startsWith('Left') ? 'Left' : 'Right';
  const part = name.slice(side.length);
  if (part === 'ForeArm') return `${side}Arm`;
  if (part === 'Hand') return `${side}ForeArm`;
  if (part === 'Leg') return `${side}UpLeg`;
  if (part === 'Foot') return `${side}Leg`;
  const finger = part.match(/^Hand(\w+?)([123])$/);
  if (finger) return finger[2] === '1' ? `${side}Hand` : `${side}Hand${finger[1]}${finger[2] - 1}`;
  return null;
};

const vec = (p) => new THREE.Vector3(p[0], p[1], p[2]);

// Rotation that turns a frame (main direction + side direction) onto another.
function frameRotation(mainFrom, sideFrom, mainTo, sideTo) {
  const basis = (main, side) => {
    const x = main.clone().normalize();
    const z = x.clone().cross(side).normalize();
    return new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z);
  };
  return new THREE.Quaternion().setFromRotationMatrix(basis(mainTo, sideTo).multiply(basis(mainFrom, sideFrom).transpose()));
}

// bones: the legend's bones in their rest pose (matrixWorld up to date).
// boneInverses: the avatar file's own inverse bind matrices, same order.
export function fitHumanSkeleton({ bones, boneInverses, shape, profile, hems = null }) {
  const index = new Map(bones.map((bone, i) => [bone.name, i]));
  const joints = shape.meta.joints;
  const h = (name) => vec(joints[name]?.[0] ?? joints[name.replace(/4$/, '3')][1]); // MakeHuman joint
  const rest = (name) => new THREE.Vector3().setFromMatrixPosition(bones[index.get(name)].matrixWorld);
  const bind = (name) => new THREE.Vector3().setFromMatrixPosition(boneInverses[index.get(name)].clone().invert());
  const scaleOf = (key) => profile?.bulk?.[key] ?? 1;

  // ---- torso, neck and head: one natural piece, hung from the shoulders ----
  const midOf = (a, b) => a.add(b).multiplyScalar(0.5);
  const hMid = midOf(h('LeftArm'), h('RightArm'));
  const aMid = midOf(rest('LeftArm'), rest('RightArm'));
  const t = scaleOf('Spine2');
  const torso = new THREE.Matrix4().makeTranslation(aMid.x, aMid.y, aMid.z)
    .multiply(new THREE.Matrix4().makeScale(t, 1, t))
    .multiply(new THREE.Matrix4().makeTranslation(-hMid.x, -hMid.y, -hMid.z));
  const eyeMid = midOf(vec(shape.meta.eyes.left.centre), vec(shape.meta.eyes.right.centre));
  const eyeSpot = eyeMid.clone().applyMatrix4(torso);
  eyeSpot.z += 0.018; // the game's head joint sits a little further forward
  const s = scaleOf('Head');
  const head = new THREE.Matrix4().makeTranslation(eyeSpot.x, eyeSpot.y, eyeSpot.z)
    .multiply(new THREE.Matrix4().makeScale(s, s, s))
    .multiply(new THREE.Matrix4().makeTranslation(-eyeMid.x, -eyeMid.y, -eyeMid.z));
  const neck = new THREE.Matrix4();
  neck.elements.forEach((_, i) => { neck.elements[i] = (torso.elements[i] + head.elements[i]) / 2; });

  const world = new Map([['Hips', torso], ['Spine', torso], ['Spine1', torso], ['Spine2', torso], ['Neck', neck], ['Head', head]]);
  for (const side of ['Left', 'Right']) {
    const shift = rest(`${side}Arm`).sub(h(`${side}Arm`).applyMatrix4(torso));
    world.set(`${side}Shoulder`, new THREE.Matrix4().makeTranslation(shift.x, shift.y, shift.z).multiply(torso));
  }

  // ---- arms, hands, fingers, legs: bone by bone ----------------------------
  const turns = new Map();
  const turnOf = (name) => {
    if (!name) return new THREE.Quaternion();
    if (turns.has(name)) return turns.get(name);
    let turn;
    if (/Hand$/.test(name)) {
      const main = (at) => at(`${name}Middle1`).sub(at(name));
      const side = (at) => at(`${name}Index1`).sub(at(`${name}Pinky1`));
      turn = frameRotation(main(h), side(h), main(bind), side(bind));
    } else {
      // the smallest extra turn on top of the parent's, so nothing twists
      const parent = turnOf(PARENT(name));
      if (!index.has(CHILD[name])) return parent; // finger tips without an end joint
      const from = h(CHILD[name]).sub(h(name)).normalize().applyQuaternion(parent);
      const to = bind(CHILD[name]).sub(bind(name)).normalize();
      turn = new THREE.Quaternion().setFromUnitVectors(from, to).multiply(parent);
    }
    turns.set(name, turn);
    return turn;
  };
  const limb = (name) => {
    const i = index.get(name);
    const toRest = new THREE.Matrix4().multiplyMatrices(bones[i].matrixWorld, boneInverses[i]);
    const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(toRest)).multiply(turnOf(name));
    const key = name.replace(/^(Left|Right)/, '');
    const girth = /^Hand/.test(key) ? scaleOf('Hand') : /Leg|Foot/.test(key) ? profile?.legs?.[key === 'UpLeg' ? 'thigh' : 'calf'] ?? 1 : scaleOf(key);
    const childName = /Hand$/.test(name) ? `${name}Middle1` : CHILD[name];
    const direction = h(childName).sub(h(name));
    const stretch = index.has(childName) ? rest(childName).distanceTo(rest(name)) / direction.length() : girth;
    direction.normalize();
    const k = stretch - girth;
    const [x, y, z] = direction.toArray();
    const size = new THREE.Matrix4().set(
      girth + k * x * x, k * x * y, k * x * z, 0,
      k * y * x, girth + k * y * y, k * y * z, 0,
      k * z * x, k * z * y, girth + k * z * z, 0,
      0, 0, 0, 1,
    );
    const from = h(name);
    const to = rest(name);
    return new THREE.Matrix4().makeTranslation(to.x, to.y, to.z)
      .multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn))
      .multiply(size)
      .multiply(new THREE.Matrix4().makeTranslation(-from.x, -from.y, -from.z));
  };
  for (const name of [...Object.keys(CHILD), 'LeftHand', 'RightHand']) world.set(name, limb(name));

  const inverses = bones.map((bone) => {
    const inverse = bone.matrixWorld.clone().invert();
    let place = world.get(bone.name);
    for (let up = bone.parent; !place && up; up = up.parent) place = world.get(up.name); // toes follow the foot, and so on
    return place ? inverse.multiply(place) : inverse;
  });
  const skeleton = hems ? new THREE.Skeleton([...bones, ...hems.bones], [...inverses, ...hems.inversesOf(inverses)]) : new THREE.Skeleton(bones, inverses);
  return { skeleton, place: world, headInverse: inverses[index.get('Head')] };
}

// Whole numbers as decimals: the files store them small. (Ten times faster than
// Float32Array.from with a function.)
export function scaled(numbers, k) {
  const out = new Float32Array(numbers.length);
  for (let i = 0; i < numbers.length; i += 1) out[i] = numbers[i] * k;
  return out;
}

// All of the legend's body points, in metres (MakeHuman space).
export const humanPoints = ({ base, shape }) => scaled(shape.arrays.points, base.meta.range / 32767);

// Smooth normals for the shared points, from the faces of one or more parts.
export function pointNormals(points, base, partNames) {
  const normals = new Float32Array(points.length);
  for (const name of partNames) {
    const point = base.arrays[`${name}.point`];
    const index = base.arrays[`${name}.index`];
    for (let t = 0; t < index.length; t += 3) {
      const a = point[index[t]] * 3;
      const b = point[index[t + 1]] * 3;
      const c = point[index[t + 2]] * 3;
      const ux = points[b] - points[a];
      const uy = points[b + 1] - points[a + 1];
      const uz = points[b + 2] - points[a + 2];
      const vx = points[c] - points[a];
      const vy = points[c + 1] - points[a + 1];
      const vz = points[c + 2] - points[a + 2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      for (const v of [a, b, c]) {
        normals[v] += nx;
        normals[v + 1] += ny;
        normals[v + 2] += nz;
      }
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.sqrt(normals[i] ** 2 + normals[i + 1] ** 2 + normals[i + 2] ** 2) || 1;
    normals[i] /= l;
    normals[i + 1] /= l;
    normals[i + 2] /= l;
  }
  return normals;
}

// A ready-to-skin geometry for one part of the body ("skin", "lashes", ...).
export function humanGeometry(base, points, normals, name) {
  const point = base.arrays[`${name}.point`];
  const count = point.length;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    for (let k = 0; k < 3; k += 1) {
      position[i * 3 + k] = points[point[i] * 3 + k];
      normal[i * 3 + k] = normals[point[i] * 3 + k];
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(scaled(base.arrays[`${name}.uv`], 1 / 65535), 2));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(base.arrays[`${name}.bones`], 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(base.arrays[`${name}.weights`], 4, true));
  geometry.setIndex(new THREE.BufferAttribute(base.arrays[`${name}.index`], 1));
  geometry.computeBoundingSphere();
  return geometry;
}
