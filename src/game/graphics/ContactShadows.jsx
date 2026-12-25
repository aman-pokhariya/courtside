// Contact shadows: the soft dark patches right where things touch the floor.
// Real photos always have them (ambient occlusion), and without them a
// player looks like they float above the court, even with a sun shadow.
//
//   body  a soft oval under the player, sized to the legend's height
//   feet  one small patch under each shoe; it fades as the foot lifts
//   ball  a patch under the ball that grows and fades as the ball rises
//
// Cheap: a few see-through quads, no extra render passes, so they also run on
// Low quality (where the sun shadow is switched off).
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { live } from '../state/live.js';
import { getQualityConfig } from './quality.js';

const BALL_RADIUS = 0.12;
const FLOOR_Y = 0.007; // above the court lines (0.004), below anything else
const PLANE = new THREE.PlaneGeometry(1, 1);
const { clamp } = THREE.MathUtils;

let blobTexture = null;
// A soft radial falloff (close to a gaussian), black with alpha.
function getBlobTexture() {
  if (blobTexture) return blobTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x + 0.5) / size * 2 - 1;
      const dy = (y + 0.5) / size * 2 - 1;
      const r = Math.min(1, Math.hypot(dx, dy));
      // Dense core, long soft tail, exactly 0 at the edge.
      image.data[(y * size + x) * 4 + 3] = Math.round(Math.exp(-r * r * 3.2) * (1 - r * r) ** 1.5 * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  blobTexture = new THREE.CanvasTexture(canvas);
  blobTexture.colorSpace = THREE.NoColorSpace;
  return blobTexture;
}

function makeBlob(renderOrder) {
  const mesh = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({
    color: '#000000',
    map: getBlobTexture(),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = renderOrder;
  mesh.frustumCulled = false;
  return mesh;
}

function useBlobs(names) {
  const blobs = useMemo(() => Object.fromEntries(names.map((name) => [name, makeBlob(name === 'body' ? 2 : 3)])), [names]);
  useEffect(() => () => Object.values(blobs).forEach((mesh) => mesh.material.dispose()), [blobs]);
  return blobs;
}

// With a real sun shadow the contact patches can be lighter.
const strengthFor = (level) => (getQualityConfig(level).shadows ? 0.85 : 1);

const PLAYER_BLOBS = ['body', 'Left', 'Right'];
const foot = new THREE.Vector3();
const toe = new THREE.Vector3();

// player: play/Player.js. bodyRef: the group that holds their skeleton.
export function PlayerShadow({ player, bodyRef, level }) {
  const blobs = useBlobs(PLAYER_BLOBS);
  const feet = useMemo(() => ({ Left: null, Right: null }), []);
  const strength = strengthFor(level);

  useFrame(() => {
    const { position, yaw } = player;
    const scale = clamp(player.character.heightM / 1.88, 0.85, 1.2);
    // Body: a wide, soft oval (wider across the shoulders than front-to-back).
    blobs.body.position.set(position.x, FLOOR_Y, position.z);
    blobs.body.rotation.set(-Math.PI / 2, 0, yaw);
    blobs.body.scale.set(1.25 * scale, 0.95 * scale, 1);
    blobs.body.material.opacity = 0.42 * strength;

    const body = bodyRef.current?.children[0]; // another one after a change of the graphics level
    if (feet.body !== body) Object.assign(feet, { body, Left: null, Right: null });
    for (const side of ['Left', 'Right']) {
      const blob = blobs[side];
      feet[side] ??= body?.getObjectByName(`${side}Foot`) ?? null;
      const toes = feet[side]?.getObjectByName(`${side}ToeBase`);
      blob.visible = Boolean(toes);
      if (!toes) continue;
      feet[side].getWorldPosition(foot);
      toes.getWorldPosition(toe);
      const lift = Math.max(0, Math.min(foot.y, toe.y + 0.04) - 0.07 * scale);
      const fade = clamp(1 - lift / 0.32, 0, 1);
      const spread = 1 + lift * 2.2;
      // Centred between ankle and toes, turned along the foot.
      blob.position.set((foot.x + toe.x) / 2, FLOOR_Y + 0.0005, (foot.z + toe.z) / 2);
      blob.rotation.set(-Math.PI / 2, 0, Math.atan2(toe.x - foot.x, toe.z - foot.z));
      blob.scale.set(0.24 * scale * spread, 0.46 * scale * spread, 1);
      blob.material.opacity = 0.62 * strength * fade * fade;
    }
  });
  return PLAYER_BLOBS.map((name) => <primitive key={name} object={blobs[name]} dispose={null} />);
}

const BALL_BLOB = ['ball'];

// Dark and tight on the floor, faint and wide when the ball is high up.
export function BallShadow({ level }) {
  const { ball } = useBlobs(BALL_BLOB);
  const strength = strengthFor(level);
  useFrame(() => {
    const { position } = live.ball;
    const height = Math.max(0, position.y - BALL_RADIUS);
    const fade = clamp(1 - height / 3.2, 0, 1);
    const size = BALL_RADIUS * 2 * (1.25 + height * 0.55);
    ball.visible = fade > 0.01;
    ball.position.set(position.x, FLOOR_Y + 0.001, position.z);
    ball.scale.set(size, size, 1);
    ball.material.opacity = 0.72 * strength * fade * fade;
  });
  return <primitive object={ball} dispose={null} />;
}
