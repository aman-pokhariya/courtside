// Draws the chosen venue inside the game's <Canvas>. It waits (React Suspense)
// until the venue's code and pictures are there.
import { useThree } from '@react-three/fiber';
import { use, useEffect, useLayoutEffect } from 'react';
import { loadCrowd } from '../crowd/loadCrowd.js';
import { forgetPictures, preloadPictures } from '../loading/pictures.js';
import { getQualityConfig } from '../graphics/quality.js';
import { BALL_PICTURES, CROWDED, VENUE_PICTURES } from './pictures.js';
import { getVenue } from './registry.js';
import { setVenueLook } from './venueLook.js';

const modules = new Map(); // React needs the same promise every time it asks
function loadModule(venueId) {
  if (!modules.has(venueId)) {
    const request = getVenue(venueId).load();
    modules.set(venueId, request);
    request.catch(() => modules.delete(venueId)); // so the next try downloads it again
  }
  return modules.get(venueId);
}

// Downloads a venue before it is shown.
export function preloadVenue(venueId) {
  loadModule(venueId).catch(() => {});
  preloadPictures([...BALL_PICTURES, ...VENUE_PICTURES[venueId]]);
  if (CROWDED.includes(venueId)) loadCrowd().catch(() => {});
}

export default function VenueScene({ venueId, level = 'high', nets, scoreboardTexture }) {
  const { default: Venue, look } = use(loadModule(venueId));
  const gl = useThree((state) => state.gl);
  useLayoutEffect(() => {
    setVenueLook(venueId, look ?? {});
    gl.toneMappingExposure = look?.exposure ?? 1;
  }, [venueId, look, gl]);
  // The pictures of the venue before this one aren't needed any more.
  useEffect(() => forgetPictures([...BALL_PICTURES, ...VENUE_PICTURES[venueId]]), [venueId]);
  return <Venue level={level} quality={getQualityConfig(level)} northNetPulseRef={nets.north} southNetPulseRef={nets.south} scoreboardTexture={scoreboardTexture} />;
}
