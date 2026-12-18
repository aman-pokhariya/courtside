// Two-tier courtside basketball rack positioned outside the West boundary line.
import { Html } from '@react-three/drei';
import { useMemo, useState } from 'react';
import { getBallTierMeta } from '../../lib/constants.js';
import BasketballMesh from './BasketballMesh.jsx';
import { RACK_POS } from './courtConfig.js';

export default function BasketballRack({
  projects,
  nearRack,
  heldProjectId,
  onPickProject,
  onOpenRackPicker,
}) {
  const [hoveredId, setHoveredId] = useState(null);
  const sorted = useMemo(
    () =>
      [...projects].sort((a, b) => {
        const ta = getBallTierMeta(a);
        const tb = getBallTierMeta(b);
        return ta.price - tb.price || a.order - b.order;
      }),
    [projects],
  );

  const perRow = Math.max(4, Math.ceil(sorted.length / 2));
  const rackLength = Math.max(3.8, perRow * 0.78 + 0.6);

  return (
    <group position={[RACK_POS[0] - 1.4, 0, RACK_POS[2]]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 0.025, 1.25]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.35, 1.5, 36]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={nearRack ? 0.9 : 0.35} />
      </mesh>

      {[-rackLength / 2, rackLength / 2].map((x) => (
        <mesh key={x} position={[x, 0.72, 0]} castShadow>
          <boxGeometry args={[0.1, 1.44, 0.62]} />
          <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.35} />
        </mesh>
      ))}
      {[0.46, 1.08].map((y) => (
        <group key={y}>
          <mesh position={[0, y, -0.16]} castShadow>
            <boxGeometry args={[rackLength, 0.06, 0.06]} />
            <meshStandardMaterial color="#64748b" metalness={0.75} />
          </mesh>
          <mesh position={[0, y, 0.16]} castShadow>
            <boxGeometry args={[rackLength, 0.06, 0.06]} />
            <meshStandardMaterial color="#64748b" metalness={0.75} />
          </mesh>
        </group>
      ))}

      {sorted.map((project, index) => {
        const isTopRow = index >= perRow;
        const col = isTopRow ? index - perRow : index;
        const rowCount = isTopRow ? sorted.length - perRow : Math.min(perRow, sorted.length);
        const startX = -((rowCount - 1) * 0.72) / 2;
        const bx = startX + col * 0.72;
        const by = isTopRow ? 1.32 : 0.7;
        const meta = getBallTierMeta(project);
        const id = project._id ?? project.slug;
        const isHovered = nearRack && hoveredId === id;

        if (heldProjectId === id) return null;

        return (
          <group
            key={id}
            position={[bx, by, 0]}
            onPointerOver={(event) => {
              event.stopPropagation();
              setHoveredId(id);
            }}
            onPointerOut={() => setHoveredId((current) => current === id ? null : current)}
            onClick={(event) => {
              event.stopPropagation();
              onPickProject(project);
            }}
          >
            <BasketballMesh tier={meta.tier} radius={0.22} highlighted={isHovered} />
            {isHovered && (
              <Html position={[0, 0.36, 0]} center distanceFactor={11} style={{ pointerEvents: 'none' }}>
                <span className="whitespace-nowrap rounded-full border border-white/25 bg-ink-950/90 px-2 py-0.5 text-[10px] font-bold text-white shadow-md">
                  ${meta.price} · {project.title}
                </span>
              </Html>
            )}
          </group>
        );
      })}

      {nearRack && (
        <Html position={[0, 2.05, 0]} center distanceFactor={12}>
          <button
            type="button"
            onClick={onOpenRackPicker}
            className="pointer-events-auto cursor-pointer whitespace-nowrap rounded-full border border-amber-400/50 bg-ink-950/90 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md transition hover:scale-105"
          >
            <span className="mr-1.5 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">E</span>
            Browse Project Balls ({sorted.length})
          </button>
        </Html>
      )}
    </group>
  );
}
