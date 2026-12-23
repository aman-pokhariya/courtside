// Graphics quality presets. One setting ("Low" ... "Ultra") switches many
// expensive features on or off, so the game runs well on any computer.
import * as THREE from 'three';

export const QUALITY_LEVELS = [
  { id: 'low', label: 'Low', hint: 'Old laptops & phones' },
  { id: 'medium', label: 'Medium', hint: 'Balanced' },
  { id: 'high', label: 'High', hint: 'Recommended' },
  { id: 'ultra', label: 'Ultra', hint: 'Gaming PCs' },
];

// What each level turns on. Venues, the crowd and post-processing read these.
//   dpr             pixel density range (higher = sharper, slower)
//   shadows         real-time sun/key-light shadows (the player's shadow)
//   shadowMapSize   shadow sharpness (texels across the shadow box)
//   sunExtent       half-size in metres of the shadow box that follows the player
//   shadowSoftness  blur of shadow edges, in shadow-map texels
//   contactShadows  soft dark patches under feet and ball (all levels)
//   postfx          tone mapping, colour grade, bloom, anti-aliasing, vignette
//   ao              ambient occlusion: soft darkening where things meet
//   aoHalfRes       compute AO at half resolution (much cheaper)
//   bloomIntensity  glow strength of real light sources (0 = off)
//   bloomThreshold  only pixels brighter than this glow (HDR, 1 = white)
//   reflections     mirror-like reflections in glossy floors
//   reflectorRes    resolution of those reflections
//   crowdDensity    share of seats with fans in them (0..1)
//   lightShafts     visible beams under arena lights
//   glass           see-through physical glass backboards
//   filmGrain       very fine film grain (ultra only)
//   envResolution   resolution of baked environment reflections
const TABLE = {
  low: {
    dpr: [1, 1], shadows: false, shadowMapSize: 1024, sunExtent: 10, shadowSoftness: 1.5, contactShadows: true,
    postfx: false, ao: false, aoHalfRes: true, bloomIntensity: 0, bloomThreshold: 1.1,
    reflections: false, reflectorRes: 256, crowdDensity: 0.35, lightShafts: false, glass: false, filmGrain: false, envResolution: 128,
  },
  medium: {
    dpr: [1, 1.25], shadows: true, shadowMapSize: 2048, sunExtent: 12, shadowSoftness: 1.8, contactShadows: true,
    postfx: true, ao: false, aoHalfRes: true, bloomIntensity: 0.35, bloomThreshold: 1.0,
    reflections: false, reflectorRes: 256, crowdDensity: 0.65, lightShafts: true, glass: false, filmGrain: false, envResolution: 256,
  },
  high: {
    dpr: [1, 1.5], shadows: true, shadowMapSize: 2048, sunExtent: 15, shadowSoftness: 2, contactShadows: true,
    postfx: true, ao: true, aoHalfRes: true, bloomIntensity: 0.42, bloomThreshold: 0.95,
    reflections: true, reflectorRes: 512, crowdDensity: 0.9, lightShafts: true, glass: true, filmGrain: false, envResolution: 256,
  },
  ultra: {
    dpr: [1, 2], shadows: true, shadowMapSize: 4096, sunExtent: 19, shadowSoftness: 2.2, contactShadows: true,
    postfx: true, ao: true, aoHalfRes: false, bloomIntensity: 0.48, bloomThreshold: 0.92,
    reflections: true, reflectorRes: 1024, crowdDensity: 1, lightShafts: true, glass: true, filmGrain: true, envResolution: 512,
  },
};

export function getQualityConfig(level = 'high') {
  const id = TABLE[level] ? level : 'high';
  return { level: id, ...TABLE[id] };
}

// Props for the React Three Fiber <Canvas>:  <Canvas {...getCanvasProps(level)} camera={...}>
// With post-processing on, the renderer itself skips tone mapping ("flat")
// because <PostFx> tone-maps (AgX) as the last step. Exposure always comes
// from gl.toneMappingExposure (set per venue by VenueScene); the PostFx tone
// mapping reads the same value, so both paths match.
export function getCanvasProps(level = 'high') {
  const quality = getQualityConfig(level);
  return {
    dpr: quality.dpr,
    // 'percentage' = PCF shadows (three r187 removed PCFSoft; shadow-radius
    // softens the edges instead). false = none.
    shadows: quality.shadows ? 'percentage' : false,
    flat: quality.postfx,
    gl: {
      antialias: !quality.postfx, // SMAA in post-processing replaces MSAA
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
      // Without post-processing the renderer tone-maps by itself (same AgX curve).
      // (No toneMappingExposure here: VenueScene owns it, and re-applying these
      // props on a quality change must not reset the venue's exposure.)
      toneMapping: quality.postfx ? THREE.NoToneMapping : THREE.AgXToneMapping,
    },
  };
}
