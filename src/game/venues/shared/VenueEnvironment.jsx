// Image-based lighting + sky from a real HDR photo (Poly Haven, CC0).
// This is what makes a venue look photographic: reflections in the rim,
// the ball and the floor come from the real place in the photo.
//
//   <VenueEnvironment files={publicUrl('venues/beach/sky_2k.hdr')} background ground={{ height: 8, radius: 120 }} />
//
// files                    .hdr (or .exr) under public/venues/<id>/
// background               true = show the photo as the sky; false = lighting only
// ground                   { height, radius, scale } projects the photo onto a ground
//                          dome, so its horizon sits on the floor (outdoor venues)
// environmentIntensity     strength of the light from the photo
// backgroundIntensity      brightness of the visible sky (separately)
// backgroundBlurriness     0..1, soften the sky (hides low-res HDRs)
// rotationY                spin the photo so the sun comes from the right side
// clamp                    brightest allowed pixel (default 6). Real HDR photos
//                          contain the sun at thousands of times the sky's
//                          brightness; left in, it blows skin, leaves and paint
//                          out to pure white. VenueSun already provides the
//                          sun's direct light, so the photo's sun is clamped.
//                          Pass null to keep the raw photo.
import { Environment, useEnvironment } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';

const LUMA = [0.2126, 0.7152, 0.0722];

// Scale down (keeping the colour) every pixel brighter than `max`, in place.
// Done once per texture; drei caches the texture per file.
function clampHdr(texture, max) {
  if (!texture?.image?.data || !Number.isFinite(max)) return texture;
  if (texture.userData.clampedTo === max) return texture;
  const { data } = texture.image;
  const half = texture.type === THREE.HalfFloatType;
  const read = half ? (i) => THREE.DataUtils.fromHalfFloat(data[i]) : (i) => data[i];
  const write = half ? (i, v) => { data[i] = THREE.DataUtils.toHalfFloat(v); } : (i, v) => { data[i] = v; };
  const stride = data.length / (texture.image.width * texture.image.height);
  if (stride < 3) return texture;
  for (let i = 0; i < data.length; i += stride) {
    const r = read(i);
    const g = read(i + 1);
    const b = read(i + 2);
    const l = r * LUMA[0] + g * LUMA[1] + b * LUMA[2];
    if (l > max) {
      const k = max / l;
      write(i, r * k);
      write(i + 1, g * k);
      write(i + 2, b * k);
    }
  }
  texture.userData.clampedTo = max;
  texture.needsUpdate = true;
  return texture;
}

function ClampedEnvironment({ files, background, ground, environmentIntensity, backgroundIntensity, backgroundBlurriness, rotationY, clamp }) {
  const raw = useEnvironment({ files });
  const map = useMemo(() => (clamp == null ? raw : clampHdr(raw, clamp)), [raw, clamp]);
  return (
    <Environment
      // drei's ground projection loads `files` itself too; it gets the same
      // cached (already clamped) texture back.
      files={ground ? files : undefined}
      map={map}
      background={background}
      ground={ground}
      environmentIntensity={environmentIntensity}
      backgroundIntensity={backgroundIntensity}
      backgroundBlurriness={backgroundBlurriness}
      backgroundRotation={[0, rotationY, 0]}
      environmentRotation={[0, rotationY, 0]}
    />
  );
}

export default function VenueEnvironment({
  files,
  background = true,
  ground,
  environmentIntensity = 1,
  backgroundIntensity = 1,
  backgroundBlurriness = 0,
  rotationY = 0,
  clamp = 6,
}) {
  if (!files) return null;
  return (
    <ClampedEnvironment
      files={files}
      background={background}
      ground={ground}
      environmentIntensity={environmentIntensity}
      backgroundIntensity={backgroundIntensity}
      backgroundBlurriness={backgroundBlurriness}
      rotationY={rotationY}
      clamp={clamp}
    />
  );
}
