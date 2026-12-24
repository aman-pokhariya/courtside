// Post-processing: what a real camera and a colourist do to the picture.
// Mount it LAST inside the <Canvas>.
//   N8AO          ambient occlusion: soft darkening where things meet (feet on
//                 the floor, the hoop's base, corners) - a big part of looking real
//   Bloom         only true light sources glow (lamps, LEDs, the sun's glint);
//                 thresholded in HDR so white jerseys and lines don't haze over
//   ToneMapping   AgX, the filmic curve used by Blender: natural highlights,
//                 no cartoon over-saturation. Exposure = gl.toneMappingExposure,
//                 which VenueScene sets from the venue's `look.exposure`
//   Grade         gentle contrast + saturation (venues can nudge both)
//   Vignette      a light darkening of the corners, like a camera lens
//   SMAA          smooth edges
//   Noise         very fine film grain (Ultra only)
// Every venue's `look` (venues/venueLook.js) is read once per frame, so the
// grade follows the venue without re-rendering React.
import { useFrame } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import { Component, useRef, useState } from 'react';
import { venueLook } from '../venues/venueLook.js';
import { getQualityConfig } from './quality.js';

// Baseline grade. Venue looks add to these (look.contrast / look.saturation).
const BASE_VIGNETTE = 0.42;

// If a GPU can't run one of the effects, show the plain picture instead of a black screen.
class PostFxBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.warn('[PostFx] post-processing disabled:', error?.message ?? error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function GradeDriver({ quality, bloomRef, vignetteRef, onLookChange, lookVersion }) {
  useFrame(() => {
    if (venueLook.version !== lookVersion) onLookChange(venueLook.version);
    const bloom = bloomRef.current;
    if (bloom) {
      bloom.intensity = venueLook.bloom ?? quality.bloomIntensity;
      const threshold = venueLook.bloomThreshold ?? quality.bloomThreshold;
      if (bloom.luminanceMaterial && bloom.luminanceMaterial.threshold !== threshold) bloom.luminanceMaterial.threshold = threshold;
    }
    if (vignetteRef.current) vignetteRef.current.darkness = venueLook.vignette ?? BASE_VIGNETTE;
  });
  return null;
}

// composerRef: gets the EffectComposer, for the warm-up.
export default function PostFx({ level = 'high', composerRef }) {
  const quality = getQualityConfig(level);
  const bloomRef = useRef(null);
  const vignetteRef = useRef(null);
  // Re-render only when the venue's look changes (to switch AO on/off).
  const [lookVersion, setLookVersion] = useState(venueLook.version);
  if (!quality.postfx) return null;

  // A venue may switch AO off, but only the quality level can switch it on (cost).
  const ao = Boolean(quality.ao) && (venueLook.ao ?? true);
  const ultra = quality.level === 'ultra';
  return (
    <PostFxBoundary>
      <GradeDriver
        quality={quality}
        bloomRef={bloomRef}
        vignetteRef={vignetteRef}
        lookVersion={lookVersion}
        onLookChange={setLookVersion}
      />
      <EffectComposer ref={composerRef} multisampling={0} enableNormalPass={false}>
        {ao ? (
          <N8AO
            halfRes={quality.aoHalfRes}
            depthAwareUpsampling
            quality={ultra ? 'medium' : 'performance'}
            aoRadius={1.1}
            distanceFalloff={0.6}
            intensity={ultra ? 2.2 : 1.9}
            color="black"
          />
        ) : <></>}
        <Bloom
          ref={bloomRef}
          mipmapBlur
          intensity={quality.bloomIntensity}
          luminanceThreshold={quality.bloomThreshold}
          luminanceSmoothing={0.25}
          radius={0.6}
          levels={ultra ? 7 : 6}
        />
        <ToneMapping mode={ToneMappingMode.AGX} />
        {/* No BrightnessContrast / HueSaturation here: in this effect chain they blew
            parts of the picture out to pure white (seen in the arena). The venues'
            look.contrast / look.saturation values are kept for a future grade pass. */}
        <Vignette ref={vignetteRef} eskil={false} offset={0.32} darkness={BASE_VIGNETTE} />
        {quality.filmGrain ? <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.12} /> : <></>}
        <SMAA />
      </EffectComposer>
    </PostFxBoundary>
  );
}
