import { publicUrl } from '../publicUrl.js';

// Prepare copies: useGLTF caches its source clips and multiple players can share them.
export const PLAYER_ANIMATIONS = [
  ['idle', publicUrl('models/anim-idle.glb')],
  ['walk', publicUrl('models/anim-walk.glb')],
  ['run', publicUrl('models/anim-jog.glb')],
  ['sprint', publicUrl('models/anim-run.glb')],
  ['jump', publicUrl('models/anim-jump.glb')],
];

export function preparePlayerClip(source, name, model, sourceRig) {
  if (!source) throw new Error(`Missing player animation: ${name}`);
  const clip = source.clone();
  clip.name = name;
  clip.tracks = clip.tracks.filter((track) => {
    const split = track.name.lastIndexOf('.');
    const boneName = track.name.slice(0, split);
    const property = track.name.slice(split + 1);
    const bone = model.getObjectByName(boneName);
    // The run file contains end joints absent from the avatar, and translations
    // from a different body. Keep the avatar's bone lengths and animate rotations.
    if (!bone || property === 'scale') return false;
    if (property !== 'position') return true;
    if (!/hips$/i.test(boneName)) return false;

    const sourceHips = sourceRig.getObjectByName(boneName);
    const heightOffset = bone.position.y - (sourceHips?.position.y ?? bone.position.y);
    // GLTF cubic splines store [in tangent, value, out tangent] per key.
    const cubic = track.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline;
    for (let i = 0; i < track.values.length; i += 3) {
      const tangent = cubic && Math.floor(i / 3) % 3 !== 1;
      track.values[i] = tangent ? 0 : bone.position.x;
      track.values[i + 2] = tangent ? 0 : bone.position.z;
      if (!tangent) track.values[i + 1] += heightOffset;
    }
    return true;
  });
  return clip;
}
