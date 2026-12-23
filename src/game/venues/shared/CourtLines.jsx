// Regulation court lines laid over any ground. Put it a few millimetres above
// the venue's own court surface:
//
//   <CourtLines style={{ lines: '#ffffff', paint: 'rgba(160,30,30,0.85)', wear: 0.3 }} />
//   <CourtLines style={{ lines: '#f2f2f2' }} wet={0.8} />     // rain-soaked court
//
// See courtLines.js for the style options. The lines receive shadows.
//   wet       0..1 glossy, reflective paint (rain / fresh varnish)
//   opacity   paint coverage over the ground (0.92 = slightly see-through, as on asphalt)
import { useMemo } from 'react';
import { COURT_CANVAS, getCourtLinesTexture } from './courtLines.js';

export default function CourtLines({ style = {}, res = 1, y = 0.004, roughness = 0.62, metalness = 0, opacity = 0.94, envMapIntensity = 1, wet = 0 }) {
  const styleKey = JSON.stringify(style);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const texture = useMemo(() => getCourtLinesTexture(style, res), [styleKey, res]);
  const wetness = Math.max(0, Math.min(1, wet));
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} receiveShadow renderOrder={1}>
      <planeGeometry args={COURT_CANVAS.sizeM} />
      <meshStandardMaterial
        map={texture}
        transparent
        opacity={opacity}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
        roughness={roughness * (1 - wetness * 0.8)}
        metalness={metalness}
        envMapIntensity={envMapIntensity * (1 + wetness * 1.5)}
      />
    </mesh>
  );
}
