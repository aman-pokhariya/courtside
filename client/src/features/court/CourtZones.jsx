// Courtside desks, benches, trophy case, whiteboard, and hidden perimeter spots — all placed cleanly OUTSIDE the court lines.
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { StrategyChalkboard, TeamBench, TrophyCase, JumbotronConsole, ScorerPressTable, ServiceMarker } from './CourtsideFurniture.jsx';
import { COURT_HOTSPOTS } from './courtConfig.js';

function ProximityRing({ position, radius, color, active, discovered, secret }) {
  const ringRef = useRef(null);

  useFrame(({ clock }) => {
    if (!ringRef.current) return;
    const t = clock.getElapsedTime();
    const pulse = active ? 1 + Math.sin(t * 5) * 0.06 : 1 + Math.sin(t * 2) * 0.02;
    ringRef.current.scale.set(pulse, pulse, 1);
  });

  return (
    <mesh ref={ringRef} position={[position[0], 0.025, position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[Math.max(0.85, radius * 0.42), Math.max(1.0, radius * 0.48), 36]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={active ? 0.92 : secret ? (discovered ? 0.52 : 0.24) : 0.38}
      />
    </mesh>
  );
}

export default function CourtZones({ activeHotspotId, discoveredSecrets, onInspectHotspot, scoreboardTexture }) {
  return (
    <group>
      {/* All desks & sideline props are placed cleanly OUTSIDE the court lines (|x| >= 14.0) */}
      <StrategyChalkboard position={[14.3, 0, -6.0]} />
      <TeamBench position={[14.3, 0, 3.5]} />
      <TrophyCase position={[14.3, 0, 12.2]} />
      <ScorerPressTable position={[-14.3, 0, 4.5]} scoreboardTexture={scoreboardTexture} />
      <JumbotronConsole position={[-14.3, 0, 12.2]} scoreboardTexture={scoreboardTexture} />

      {COURT_HOTSPOTS.map((spot) => {
        const isActive = activeHotspotId === spot.id;
        const isDiscovered = discoveredSecrets.includes(spot.id);
        return (
          <group key={spot.id}>
            <ProximityRing
              position={spot.position}
              radius={spot.radius}
              color={spot.accent}
              active={isActive}
              discovered={isDiscovered}
              secret={spot.secret}
            />

            {spot.secret && (
              <ServiceMarker
                position={spot.id === 'secret-stanchion' ? [1.05, spot.position[1], spot.position[2]] : spot.position}
                color={spot.accent}
                discovered={isDiscovered}
              />
            )}

            {isActive && (
              <Html position={[spot.position[0], 2.1, spot.position[2]]} center distanceFactor={14}>
                <button
                  type="button"
                  onClick={() => onInspectHotspot(spot)}
                  className="pointer-events-auto cursor-pointer whitespace-nowrap rounded-full border border-white/25 bg-ink-950/90 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md transition hover:scale-105 hover:border-accent"
                >
                  <span className="mr-1.5 rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold text-ink-950">E</span>
                  {spot.title}
                </button>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}
