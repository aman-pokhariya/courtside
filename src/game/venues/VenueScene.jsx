// Draws the chosen venue inside the game's <Canvas>. The venue module loads
// on demand; until it (and its HDR sky) is ready a plain placeholder keeps
// the court playable, so the game never shows a black screen.
// onReady is called once the real venue is on screen (or once it is clear
// it failed and the placeholder stays), so timed games can wait for it.
import { useThree } from '@react-three/fiber';
import { Component, Suspense, useEffect, useState } from 'react';
import { getQualityConfig } from '../graphics/quality.js';
import ShaderWarmup from '../graphics/ShaderWarmup.jsx';
import { getVenue } from './registry.js';
import { setVenueLook } from './venueLook.js';
import VenueFallback from './shared/VenueFallback.jsx';

class VenueErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error(`[venue] "${this.props.venueId}" failed to render:`, error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

// Mounts only when everything around it has finished loading (Suspense).
// Used when the venue failed and the placeholder stays.
function ReadySignal({ onReady }) {
  useEffect(() => { onReady?.(); }, [onReady]);
  return null;
}

function useVenueModule(venueId) {
  const [loaded, setLoaded] = useState({ id: null, module: null });
  useEffect(() => {
    let alive = true;
    getVenue(venueId).load()
      .then((module) => { if (alive) setLoaded({ id: venueId, module }); })
      .catch((error) => {
        console.error(`[venue] could not load "${venueId}":`, error);
        if (alive) setLoaded({ id: venueId, module: null });
      });
    return () => { alive = false; };
  }, [venueId]);
  return { module: loaded.id === venueId ? loaded.module : null, failed: loaded.id === venueId && !loaded.module };
}

export default function VenueScene({ venueId, level = 'high', northNetPulseRef, southNetPulseRef, scoreboardTexture, onReady }) {
  const quality = getQualityConfig(level);
  const { module, failed } = useVenueModule(venueId);
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    const look = module?.look ?? {};
    setVenueLook(venueId, look);
    gl.toneMappingExposure = look.exposure ?? 1;
  }, [module, venueId, gl]);

  const props = { level, quality, northNetPulseRef, southNetPulseRef, scoreboardTexture };
  const fallback = <VenueFallback {...props} />;
  // The placeholder for good: the venue failed, so the game goes on without it.
  const finalFallback = <>{fallback}<ReadySignal onReady={onReady} /></>;
  const Venue = module?.default;
  if (!Venue) return failed ? finalFallback : fallback;
  return (
    <VenueErrorBoundary key={venueId} venueId={venueId} fallback={finalFallback}>
      <Suspense fallback={fallback}>
        <Venue {...props} />
        {/* Mounts once the venue has loaded: compiles its shaders, then reports ready. */}
        <ShaderWarmup onDone={onReady} postfx={quality.postfx} />
      </Suspense>
    </VenueErrorBoundary>
  );
}
