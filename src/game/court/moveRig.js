// Plays recorded moves (layups, jumps, the defensive slide) on a legend, on top
// of the walking and running clips. The recordings are in
// public/models/humans/moves.bin; scripts/motion/README.md says how it's made.
import { MathUtils, Quaternion, Vector3 } from 'three';

// moves: the parsed moves.bin
export function createMoveRig(scene, moves) {
  const { fps, bones: names, clips } = moves.meta;
  const bones = names.map((name) => scene.getObjectByName(name));
  if (!bones.every(Boolean)) return null;
  // Mirrored: every bone takes the turn of its partner on the other side. The
  // skeleton is the same on both sides, so only two signs change.
  const partner = names.map((name) => names.indexOf(name.replace(/^(Left|Right)/, (side) => (side === 'Left' ? 'Right' : 'Left'))));
  const reflect = (turn) => turn.set(turn.x, -turn.y, -turn.z, turn.w);
  const [hips] = bones;
  const hipRest = hips.position.clone();
  const base = bones.map(() => new Quaternion());
  const baseHips = new Vector3();
  const from = new Quaternion();
  const to = new Quaternion();
  let posed = false;

  function pose({ name, time, weight, mirror = false }) {
    const clip = clips[name];
    const turns = moves.arrays[`${name}.turns`];
    const heights = moves.arrays[`${name}.hips`];
    const last = clip.frames - 1;
    let at = (time - clip.from) * fps;
    at = clip.loop ? MathUtils.euclideanModulo(at, last) : MathUtils.clamp(at, 0, last - 1e-3);
    const i = Math.floor(at);
    const share = at - i;
    bones.forEach((bone, k) => {
      const offset = (i * bones.length + (mirror ? partner[k] : k)) * 4;
      from.fromArray(turns, offset).normalize();
      to.fromArray(turns, offset + bones.length * 4).normalize();
      from.slerp(to, share);
      bone.quaternion.slerp(mirror ? reflect(from) : from, weight);
    });
    // How far the hips are above or below standing height, as a share of it.
    const height = 1 + MathUtils.lerp(heights[i], heights[i + 1], share);
    hips.position.x = MathUtils.lerp(hips.position.x, hipRest.x, weight);
    hips.position.y = MathUtils.lerp(hips.position.y, hipRest.y * height, weight);
    hips.position.z = MathUtils.lerp(hips.position.z, hipRest.z, weight);
  }

  return {
    restore() {
      if (!posed) return;
      hips.position.copy(baseHips);
      bones.forEach((bone, k) => bone.quaternion.copy(base[k]));
      posed = false;
    },
    // layers: [{ name, time, weight, mirror }], the later ones on top
    apply(layers) {
      if (!layers.some(({ weight }) => weight > 1e-3)) return;
      baseHips.copy(hips.position);
      bones.forEach((bone, k) => base[k].copy(bone.quaternion));
      posed = true;
      for (const layer of layers) if (layer.weight > 1e-3) pose(layer);
    },
  };
}
