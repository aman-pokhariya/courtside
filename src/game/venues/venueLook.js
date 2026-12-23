// The current venue's "look" (exposure, bloom, grade...). VenueScene fills it
// in from the venue module's `look` export; the post effects (graphics/PostFx)
// read it every frame. Plain object on purpose: it changes rarely and is read
// in useFrame.
//
//   export const look = { exposure: 1.1, contrast: 0.05, saturation: -0.05, bloom: 0.6 };
export const DEFAULT_LOOK = {
  exposure: 1,          // overall brightness (tone-mapping exposure, applied with AgX)
  bloom: null,          // bloom strength override (null = quality default, ~0.35-0.5)
  bloomThreshold: null, // HDR brightness where glow starts (null = quality default, ~1)
  ao: null,             // ambient occlusion on/off override (null = quality default)
  vignette: null,       // corner darkening 0..1 (null = default 0.42)
  contrast: 0,          // -0.3..0.3, ADDED to the base grade (+0.07)
  saturation: 0,        // -0.3..0.3, ADDED to the base grade (+0.05)
};

export const venueLook = { ...DEFAULT_LOOK, id: 'arena', version: 0 };

export function setVenueLook(id, look = {}) {
  Object.assign(venueLook, DEFAULT_LOOK, look, { id, version: venueLook.version + 1 });
}
