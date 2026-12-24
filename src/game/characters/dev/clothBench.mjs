// Dev-only (node): how long one frame of cloth takes for each legend.
//   node src/game/characters/dev/clothBench.mjs [legend]
import { ROSTER } from '../roster.js';
import { dressInNode, loadHumanFiles, loadModel } from './loadForNode.mjs';

await loadModel('player.glb');
for (const legend of ROSTER.filter((r) => !process.argv[2] || r.id === process.argv[2])) {
  await loadHumanFiles(legend.id);
  const t0 = performance.now();
  const { scene, dressing } = await dressInNode(legend);
  const build = performance.now() - t0;
  const leg = scene.getObjectByName('LeftUpLeg');
  const step = (f) => {
    leg.rotation.x += Math.sin(f * 0.3) * 0.05;
    scene.position.z += 0.08;
    dressing.update(1 / 60);
  };
  for (let f = 0; f < 120; f += 1) step(f);
  const t1 = performance.now();
  for (let f = 0; f < 300; f += 1) step(f);
  const ms = (performance.now() - t1) / 300;
  const size = dressing.cloth.map((g) => `${g.mesh.name.replace('legend-', '')} ${g.sim.count} pts / ${g.sim.links.stretch + g.sim.links.bend} links`).join(', ');
  console.log(`${legend.id.padEnd(8)} build ${build.toFixed(0)} ms, cloth ${ms.toFixed(2)} ms per frame (${size})`);
  dressing.dispose();
}
process.exit(0);
