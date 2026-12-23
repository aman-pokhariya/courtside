import { useMemo } from 'react';
import * as THREE from 'three';
import { ArchitectureBatch, getArchitecturalTexture, tubeBetween } from './arenaArchitectureUtils.jsx';

export function ArenaRoofAndWalls() {
  const concrete = useMemo(() => getArchitecturalTexture('concrete'), []);
  const steel = useMemo(() => getArchitecturalTexture('upholstery'), []);
  const grating = useMemo(() => getArchitecturalTexture('grating'), []);
  const parts = useMemo(() => {
    const trusses = [], columns = [], purlins = [], wallPanels = [], ribs = [], ducts = [], ductBands = [], catwalkRails = [], cableTrays = [];
    const bays = 12, span = 58, bay = span / bays;
    for (const z of [-36, -24, -12, 0, 12, 24, 36]) {
      // Triangular space trusses: twin lower chords, apex chord and cross bracing.
      for (const side of [-1, 1]) trusses.push(tubeBetween([-29, 17.0, z + side * 0.55], [29, 17.0, z + side * 0.55], 0.105));
      trusses.push(tubeBetween([-29, 19.0, z], [29, 19.0, z], 0.12));
      for (let b = 0; b < bays; b++) {
        const x = -29 + b * bay, nextX = x + bay;
        for (const side of [-1, 1]) {
          trusses.push(tubeBetween([x, 17, z + side * 0.55], [nextX, 19, z], 0.06));
          trusses.push(tubeBetween([x, 19, z], [nextX, 17, z + side * 0.55], 0.06));
        }
        trusses.push(tubeBetween([x, 17, z - 0.55], [x, 17, z + 0.55], 0.055));
      }
      for (const x of [-29, 29]) {
        columns.push({ position: [x, 9.5, z], scale: [0.24, 19, 0.42] });
        for (const side of [-1, 1]) columns.push({ position: [x, 9.5, z + side * 0.27], scale: [0.72, 19, 0.12] });
        columns.push({ position: [x, 0.14, z], scale: [0.95, 0.28, 0.95] });
      }
    }
    for (let x = -28; x <= 28; x += 3.5) purlins.push({ position: [x, 19.15, 0], scale: [0.08, 0.22, 79.5] });
    // Acoustic wall panels and expansion joints keep the auditorium enclosed.
    for (const side of [-1, 1]) {
      for (let z = -37; z <= 37; z += 4) {
        wallPanels.push({ position: [side * 29.85, 11.7, z], scale: [0.18, 10.8, 3.85] });
        ribs.push({ position: [side * 29.7, 11.7, z - 1.95], scale: [0.16, 10.8, 0.06] });
      }
      for (let x = -27; x <= 27; x += 4) wallPanels.push({ position: [x, 11.7, side * 39.85], scale: [3.85, 10.8, 0.18] });
      // Galvanized ventilation trunks with couplings and branch drops.
      ducts.push(tubeBetween([side * 20.5, 16.7, -37], [side * 20.5, 16.7, 37], 0.46));
      for (let z = -36; z <= 36; z += 3) {
        ductBands.push({ position: [side * 20.5, 16.7, z], scale: [0.48, 0.48, 0.48] });
        if (z % 12 === 0) ducts.push(tubeBetween([side * 20.5, 16.7, z], [side * 25.5, 16.7, z], 0.28));
      }
      // Maintenance walkway: narrow grated floor, kickplates and handrails.
      for (const edge of [-1, 1]) {
        const x = side * 13.5 + edge * 0.68;
        catwalkRails.push(tubeBetween([x, 17.65, -36], [x, 17.65, 36], 0.025));
        catwalkRails.push(tubeBetween([x, 17.15, -36], [x, 17.15, 36], 0.022));
        purlins.push({ position: [x, 16.72, 0], scale: [0.045, 0.16, 72] });
        for (let z = -36; z <= 36; z += 3) catwalkRails.push(tubeBetween([x, 16.65, z], [x, 17.65, z], 0.022));
      }
      cableTrays.push({ position: [side * 12.0, 16.95, 0], scale: [0.28, 0.12, 72] });
      for (let z = -36; z <= 36; z += 6) catwalkRails.push(tubeBetween([side * 13.5, 16.6, z], [side * 13.5, 19, z], 0.018));
    }
    return { trusses, columns, purlins, wallPanels, ribs, ducts, ductBands, catwalkRails, cableTrays };
  }, []);
  return (
    <group>
      <mesh position={[0, 19.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[60, 80]} />
        <meshStandardMaterial color="#414950" roughness={0.83} metalness={0.32} side={THREE.DoubleSide} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 30, 9.75, 0]} receiveShadow>
            <boxGeometry args={[0.3, 19.5, 80]} />
            <meshStandardMaterial color="#43494d" roughness={0.95} bumpMap={concrete} bumpScale={0.02} />
          </mesh>
          <mesh position={[0, 9.75, side * 40]} receiveShadow>
            <boxGeometry args={[60, 19.5, 0.3]} />
            <meshStandardMaterial color="#43494d" roughness={0.95} bumpMap={concrete} bumpScale={0.02} />
          </mesh>
          <mesh position={[side * 13.5, 16.65, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.34, 72]} />
            <meshStandardMaterial map={grating} alphaTest={0.5} color="#8e979c" side={THREE.DoubleSide} roughness={0.55} metalness={0.75} />
          </mesh>
        </group>
      ))}
      <ArchitectureBatch parts={parts.trusses} kind="tube" color="#77848b" roughness={0.48} metalness={0.7} />
      <ArchitectureBatch parts={parts.columns} color="#5c676e" roughness={0.58} metalness={0.55} />
      <ArchitectureBatch parts={parts.purlins} color="#4b565e" roughness={0.6} />
      <ArchitectureBatch parts={parts.wallPanels} color="#242d36" roughness={0.92} metalness={0} bumpMap={steel} bumpScale={0.012} />
      <ArchitectureBatch parts={parts.ribs} color="#65717b" roughness={0.55} />
      <ArchitectureBatch parts={parts.ducts} kind="tube" color="#859198" roughness={0.44} metalness={0.8} />
      <ArchitectureBatch parts={parts.ductBands} kind="ring" color="#b0b8bd" roughness={0.34} metalness={0.85} />
      <ArchitectureBatch parts={parts.catwalkRails} kind="tube" color="#8d969a" roughness={0.4} metalness={0.75} />
      <ArchitectureBatch parts={parts.cableTrays} color="#252b31" roughness={0.64} />
    </group>
  );
}

export function ArenaLightingHardware({ isDay }) {
  const parts = useMemo(() => {
    const rails = [], housings = [], lenses = [], reflectors = [], fins = [], cables = [], speakers = [], speakerGrilles = [];
    for (const z of [-14, 0, 14]) {
      for (const edge of [-1, 1]) rails.push(tubeBetween([-11.5, 15.6, z + edge * 0.38], [11.5, 15.6, z + edge * 0.38], 0.065));
      rails.push(tubeBetween([-11.5, 16.2, z], [11.5, 16.2, z], 0.065));
      for (let x = -11.5; x < 11.5; x += 2.3) {
        for (const edge of [-1, 1]) rails.push(tubeBetween([x, 15.6, z + edge * 0.38], [x + 2.3, 16.2, z], 0.028));
      }
      for (const x of [-9, -3, 3, 9]) {
        housings.push({ position: [x, 15.25, z], scale: [1.7, 0.28, 0.88] });
        cables.push(tubeBetween([x, 15.45, z], [x, 18.95, z], 0.015));
        for (let fin = 0; fin < 9; fin++) fins.push({ position: [x - 0.72 + fin * 0.18, 15.46, z], scale: [0.025, 0.13, 0.82] });
        for (const lx of [-0.54, -0.18, 0.18, 0.54]) for (const lz of [-0.21, 0.21]) {
          reflectors.push({ position: [x + lx, 15.1, z + lz], scale: [0.135, 0.04, 0.135] });
          lenses.push({ position: [x + lx, 15.07, z + lz], scale: [0.085, 0.012, 0.085] });
        }
      }
    }
    for (const x of [-11, 11]) for (const z of [-18, 18]) {
      cables.push(tubeBetween([x, 12.4, z], [x, 18.9, z], 0.025));
      for (let box = 0; box < 7; box++) {
        const inward = z < 0 ? 1 : -1;
        const y = 12.15 - box * 0.27;
        const lean = box * 0.035 * inward;
        const offset = Math.max(0, box - 2) ** 2 * 0.009 * inward;
        speakers.push({ position: [x, y, z + offset], scale: [0.55, 0.25, 0.42], rotation: [-lean, 0, 0] });
        speakerGrilles.push({ position: [x, y, z + offset + inward * 0.22], scale: [0.49, 0.2, 0.012], rotation: [-lean, 0, 0] });
      }
    }
    return { rails, housings, lenses, reflectors, fins, cables, speakers, speakerGrilles };
  }, []);
  return (
    <group>
      <ArchitectureBatch parts={parts.rails} kind="tube" color="#859097" roughness={0.33} metalness={0.8} />
      <ArchitectureBatch parts={parts.housings} color="#3a4248" roughness={0.42} metalness={0.8} />
      <ArchitectureBatch parts={parts.reflectors} kind="lens" color="#c4cbd0" roughness={0.19} metalness={0.95} />
      <ArchitectureBatch parts={parts.lenses} kind="lens" color="#fff4db" emissive="#fff4db" emissiveIntensity={isDay ? 2 : 2.8} toneMapped={false} />
      <ArchitectureBatch parts={parts.fins} color="#20282f" roughness={0.5} metalness={0.8} />
      <ArchitectureBatch parts={parts.cables} kind="tube" color="#475159" roughness={0.45} metalness={0.8} />
      <ArchitectureBatch parts={parts.speakers} color="#161b20" roughness={0.75} metalness={0.15} />
      <ArchitectureBatch parts={parts.speakerGrilles} color="#353d43" roughness={0.9} metalness={0.25} bumpMap={getArchitecturalTexture('upholstery')} bumpScale={0.008} />
    </group>
  );
}
