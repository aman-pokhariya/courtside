// Clothes for the players you don't control. The full cloth physics (clothSim.js)
// takes 4 to 5 ms per player and frame, too much for six players. Here the
// graphics card moves the fabric together with the bones, like the skin, which
// costs nothing. To keep it alive, the loose parts also hang on "hem bones":
// invisible bones on a spring that lag behind the body and swing past it.
//
//   const hems = createHems(bones, ['LeftUpLeg', 'RightUpLeg', 'Spine']);
//   new THREE.Skeleton([...bones, ...hems.bones], [...inverses, ...hems.inversesOf(inverses)]);
//   hang(geometry, bones, hems, 'LeftUpLeg', loose);   // loose: 0..1 per point
//   hems.update(dt);                                   // after the animation
import * as THREE from 'three';

const SPRING = 200;       // 1/s²: swings about twice a second
const DAMPING = 7;        // 1/s
const AIR = 1.1;          // 1/s: running wind
const FURTHEST = 0.075;   // metres
const TELEPORT = 0.6;     // metres in one frame: a new spot, not a movement
const DROP = 0.3;         // metres along the bone: the point that the spring follows

export function createHems(bones, names) {
  const hems = names.map((name) => ({
    name,
    on: bones.findIndex((bone) => bone.name === name),
    bone: new THREE.Bone(),
    at: new THREE.Vector3(),       // where the hem is
    speed: new THREE.Vector3(),
    last: new THREE.Vector3(),     // where the body wanted it a moment ago
    started: false,
  }));
  hems.forEach((hem) => { hem.bone.name = `${hem.name}Hem`; });
  const target = new THREE.Vector3();
  const pull = new THREE.Vector3();
  const lag = new THREE.Vector3();
  return {
    bones: hems.map(({ bone }) => bone),
    // At rest a hem bone does the same as the bone it hangs on.
    inversesOf: (inverses) => hems.map(({ on }) => inverses[on].clone()),
    indexOf: (name) => bones.length + names.indexOf(name),
    update(dt) {
      for (const hem of hems) {
        const { at, speed, last } = hem;
        // Follows a point down the limb, so a swinging leg moves it as well.
        const limb = bones[hem.on].matrixWorld;
        target.set(0, DROP, 0).applyMatrix4(limb);
        if (!hem.started || target.distanceTo(last) > TELEPORT) {
          hem.started = true;
          at.copy(target);
          speed.set(0, 0, 0);
          last.copy(target);
        }
        const step = Math.min(dt, 0.05) / 2;
        if (step > 0) {
          lag.subVectors(target, last).divideScalar(step * 2); // how fast the limb moves
          for (let i = 0; i < 2; i += 1) {
            pull.subVectors(target, at).multiplyScalar(SPRING);
            pull.addScaledVector(speed, -DAMPING - AIR).addScaledVector(lag, DAMPING);
            speed.addScaledVector(pull, step);
            at.addScaledVector(speed, step);
          }
        }
        last.copy(target);
        lag.subVectors(at, target);
        const far = lag.length();
        if (far > FURTHEST) {
          lag.multiplyScalar(FURTHEST / far);
          at.addVectors(target, lag);
        }
        hem.bone.matrixWorld.copy(limb);
        hem.bone.matrixWorld.elements[12] += lag.x;
        hem.bone.matrixWorld.elements[13] += lag.y;
        hem.bone.matrixWorld.elements[14] += lag.z;
      }
    },
  };
}

// Moves a share of every point (loose: 0..1) from a bone to its hem bone. The
// weights still add up to 1, so standing still nothing changes.
export function hang(geometry, bones, hems, name, loose) {
  const on = bones.findIndex((bone) => bone.name === name);
  const hem = hems.indexOf(name);
  const { count } = geometry.attributes.position;
  const index = new Float32Array(count * 4);
  const weight = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) for (let k = 0; k < 4; k += 1) {
    index[i * 4 + k] = geometry.attributes.skinIndex.getComponent(i, k);
    weight[i * 4 + k] = geometry.attributes.skinWeight.getComponent(i, k);
  }
  for (let i = 0; i < count; i += 1) {
    if (!(loose[i] > 0)) continue;
    let from = -1;
    let least = -1;
    for (let k = i * 4; k < i * 4 + 4; k += 1) {
      if (index[k] === on && weight[k] > 0) from = k;
      else if (least < 0 || weight[k] < weight[least]) least = k;
    }
    if (from < 0) continue;
    const moved = weight[from] * Math.min(1, loose[i]);
    weight[from] += weight[least] - moved;
    index[least] = hem;
    weight[least] = moved;
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
}
