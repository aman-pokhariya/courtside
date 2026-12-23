// Dev-only (node): how big one legend's body and clothes are, slice by slice.
//   node src/game/characters/dev/bodyDebug.mjs shaq
import { Vector3 } from 'three';
import { sampleSurface } from '../bodyLimbs.js';
import { ROSTER } from '../roster.js';
import { dressInNode } from './loadForNode.mjs';

const legend = ROSTER.find((r) => r.id === (process.argv[2] ?? 'curry'));
const { scene, dressing } = await dressInNode(legend);
const cm = (v) => (v * 100).toFixed(1).padStart(6);
const joints = {};
for (const name of ['Head', 'Neck', 'LeftArm', 'LeftForeArm', 'LeftHand', 'Spine2', 'Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot']) {
  joints[name] = scene.getObjectByName(name).getWorldPosition(new Vector3());
  console.log(name.padEnd(12), joints[name].toArray().map(cm).join(' '));
}
console.log(`height ${cm(dressing.top - dressing.bottom)} cm`);
const clouds = dressing.parts.map((part) => {
  const garment = dressing.cloth.find((g) => g.mesh === part);
  if (!garment) return [part.name, sampleSurface(part).map(({ p }) => p)];
  return [part.name, Array.from({ length: garment.restLocal.length / 3 }, (_, i) => new Vector3().fromArray(garment.restLocal, i * 3))];
});
console.log('\nheight  piece: x range, z range (cm), points');
for (let y = joints.Neck.y; y > 0.02; y -= 0.05) {
  const row = clouds.filter(([name]) => /body|jersey|shorts|socks/.test(name)).map(([name, points]) => {
    const near = points.filter((p) => Math.abs(p.y - y) < 0.013 && Math.abs(p.x) < 0.3);
    if (near.length < 3) return null;
    const [xs, zs] = [near.map((p) => p.x), near.map((p) => p.z)];
    return `${name.replace('legend-', '')} ${cm(Math.min(...xs))}..${cm(Math.max(...xs))} ${cm(Math.min(...zs))}..${cm(Math.max(...zs))} (${near.length})`;
  }).filter(Boolean);
  console.log(cm(y), row.join(' | '));
}
dressing.dispose();
process.exit(0);
