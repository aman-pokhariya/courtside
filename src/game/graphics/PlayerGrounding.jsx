// Contact shadows: the soft dark patches right where things touch the floor.
// Real photos always have them (ambient occlusion), and without them a
// player looks like they float above the court, even with a sun shadow.
//
//   body  a soft oval under the player, sized to the legend's height
//   feet  one small patch under each shoe; it fades as the foot lifts
//   ball  a patch under the ball that grows and fades as the ball rises
//
// Cheap: four see-through quads, no extra render passes, so they also run on
// Low quality (where the sun shadow is switched off). The feet are found by
// their bone names (LeftFoot / RightFoot ...) on the player's skeleton.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { live } from '../state/live.js';
import { getQualityConfig } from './quality.js';

const BALL_RADIUS = 0.12;
const FLOOR_Y = 0.007; // above the court lines (0.004), below anything else
const FOOT_NAMES = {
  left: ['LeftFoot', 'mixamorigLeftFoot', 'left_foot', 'foot_l'],
  right: ['RightFoot', 'mixamorigRightFoot', 'right_foot', 'foot_r'],
  leftToe: ['LeftToeBase', 'mixamorigLeftToeBase', 'LeftToe_End'],
  rightToe: ['RightToeBase', 'mixamorigRightToeBase', 'RightToe_End'],
};

let blobTexture = null;
// A soft radial falloff (close to a gaussian), black with alpha.
function getBlobTexture() {
  if (blobTexture) return blobTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x + 0.5) / size * 2 - 1;
      const dy = (y + 0.5) / size * 2 - 1;
      const r = Math.min(1, Math.hypot(dx, dy));
      // Dense core, long soft tail, exactly 0 at the edge.
      const a = Math.exp(-r * r * 3.2) * (1 - r * r) ** 1.5;
      const i = (y * size + x) * 4;
      image.data[i] = 0;
      image.data[i + 1] = 0;
      image.data[i + 2] = 0;
      image.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  blobTexture = new THREE.CanvasTexture(canvas);
  blobTexture.colorSpace = THREE.NoColorSpace;
  return blobTexture;
}

function makeBlob(renderOrder) {
  const material = new THREE.MeshBasicMaterial({
    color: '#000000',
    map: getBlobTexture(),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = renderOrder;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = true;
  return mesh;
}

function findBone(root, names) {
  let found = null;
  root.traverse((obj) => {
    if (!found && names.includes(obj.name) && (obj.isBone || obj.type === 'Bone' || obj.isObject3D)) found = obj;
  });
  return found;
}

function isAttached(obj, scene) {
  let node = obj;
  while (node) {
    if (node === scene) return true;
    node = node.parent;
  }
  return false;
}

export default function PlayerGrounding({ level = 'high', strength = 1 }) {
  const quality = getQualityConfig(level);
  const scene = useThree((state) => state.scene);
  const blobs = useMemo(() => ({
    body: makeBlob(2),
    left: makeBlob(3),
    right: makeBlob(3),
    ball: makeBlob(3),
  }), []);
  const bones = useRef({ left: null, right: null, leftToe: null, rightToe: null, searchedAt: -10 });
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3() }), []);

  useEffect(() => () => {
    Object.values(blobs).forEach((mesh) => {
      mesh.geometry.dispose();
      mesh.material.dispose();
    });
  }, [blobs]);

  // With a real sun shadow the contact patches can be lighter.
  const base = (quality.shadows ? 0.85 : 1) * strength;

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const b = bones.current;
    // (Re)find the foot bones about once a second until we have them, and
    // again if the player model was swapped (new legend, model reload).
    if ((!b.left || !b.right || !isAttached(b.left, scene)) && t - b.searchedAt > 1) {
      b.searchedAt = t;
      b.left = findBone(scene, FOOT_NAMES.left);
      b.right = findBone(scene, FOOT_NAMES.right);
      b.leftToe = findBone(scene, FOOT_NAMES.leftToe);
      b.rightToe = findBone(scene, FOOT_NAMES.rightToe);
    }

    const scale = THREE.MathUtils.clamp((live.player.heightM || 1.88) / 1.88, 0.85, 1.2);
    const p = live.player.position;
    const yaw = live.player.yaw || 0;

    // Body: a wide, soft oval (wider across the shoulders than front-to-back).
    const body = blobs.body;
    body.position.set(p.x, FLOOR_Y, p.z);
    body.rotation.set(-Math.PI / 2, 0, yaw);
    body.scale.set(1.25 * scale, 0.95 * scale, 1);
    body.material.opacity = 0.42 * base;

    // Feet: under the actual shoes when we can see the bones.
    const haveFeet = b.left && b.right && isAttached(b.left, scene);
    for (const side of ['left', 'right']) {
      const blob = blobs[side];
      blob.visible = Boolean(haveFeet);
      if (!haveFeet) continue;
      const foot = b[side].getWorldPosition(tmp.a);
      const toeBone = b[`${side}Toe`];
      const toe = toeBone ? toeBone.getWorldPosition(tmp.b) : tmp.b.copy(foot).add(new THREE.Vector3(Math.sin(yaw) * 0.15, 0, Math.cos(yaw) * 0.15));
      // Centre between ankle and toe, oriented along the foot.
      const cx = (foot.x + toe.x) / 2;
      const cz = (foot.z + toe.z) / 2;
      const angle = Math.atan2(toe.x - foot.x, toe.z - foot.z);
      const lift = Math.max(0, Math.min(foot.y, toe.y + 0.04) - 0.07 * scale);
      const fade = THREE.MathUtils.clamp(1 - lift / 0.32, 0, 1);
      blob.position.set(cx, FLOOR_Y + 0.0005, cz);
      blob.rotation.set(-Math.PI / 2, 0, angle);
      const spread = 1 + lift * 2.2;
      blob.scale.set(0.24 * scale * spread, 0.46 * scale * spread, 1);
      blob.material.opacity = 0.62 * base * fade * fade;
    }

    // Ball: dark and tight on the floor, faint and wide when it's high up.
    const ball = blobs.ball;
    const bp = live.ball.position;
    const height = Math.max(0, bp.y - BALL_RADIUS);
    const fadeBall = THREE.MathUtils.clamp(1 - height / 3.2, 0, 1);
    ball.visible = fadeBall > 0.01;
    ball.position.set(bp.x, FLOOR_Y + 0.001, bp.z);
    const size = BALL_RADIUS * 2 * (1.25 + height * 0.55);
    ball.scale.set(size, size, 1);
    ball.material.opacity = 0.72 * base * fadeBall * fadeBall;
  });

  return (
    <group>
      <primitive object={blobs.body} />
      <primitive object={blobs.left} />
      <primitive object={blobs.right} />
      <primitive object={blobs.ball} />
    </group>
  );
}
