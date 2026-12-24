// The upper deck: a steep second tier of seats all the way round, packed
// with (dimly lit) fans, with a glowing LED ribbon on its front edge. It sits
// above and behind the lower bowl, out of the camera's way, and fills the top
// of the screen the way a sold-out arena does on TV.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import Crowd from '../../crowd/Crowd.jsx';
import PhoneFlashes from '../../crowd/PhoneFlashes.jsx';
import { arenaPulse } from '../../graphics/arenaPulse.js';
import { ArchitectureBatch } from '../../court/arenaArchitectureUtils.jsx';

const ROWS = 9;
const TREAD = 0.6;
const RISE = 0.56;
const FRONT_Y = 9.3;
const SEAT_PITCH = 0.62;

const LED_BASE = new THREE.Color(1.25, 1.25, 1.25);
const LED_FLASH = new THREE.Color();

// One straight section of the upper deck, built in its own space:
// the front edge runs along x, rows climb towards -z.
function UpperSection({ position, rotationY, width, ledTexture, crowd, seed, phoneFlashes }) {
  const ribbonRef = useRef(null);
  const ribbon = useMemo(() => {
    const t = ledTexture.clone();
    t.repeat.set(width / (0.75 * 16), 1);
    t.needsUpdate = true;
    return t;
  }, [ledTexture, width]);
  useEffect(() => () => ribbon.dispose(), [ribbon]);
  useFrame(({ clock }, delta) => {
    ribbon.offset.x = (ribbon.offset.x - Math.min(delta, 0.05) * 0.03) % 1;
    const m = ribbonRef.current;
    if (!m) return;
    const flash = arenaPulse.flash;
    const strobe = flash > 0.02 ? 0.6 + 0.4 * Math.sin(clock.elapsedTime * 20 + seed) : 0;
    LED_FLASH.copy(arenaPulse.color).multiplyScalar(2.4);
    m.color.copy(LED_BASE).lerp(LED_FLASH, flash * strobe);
  });

  const parts = useMemo(() => {
    const risers = [];
    const seats = [];
    const nosings = [];
    const columns = Math.floor(width / SEAT_PITCH);
    for (let row = 0; row < ROWS; row += 1) {
      const top = FRONT_Y + 0.5 + row * RISE;
      const z = -0.5 - row * TREAD;
      risers.push({ position: [0, top - 0.4, z - TREAD / 2], scale: [width, 0.8, TREAD] });
      nosings.push({ position: [0, top + 0.004, z], scale: [width, 0.02, 0.05] });
      for (let col = 0; col < columns; col += 1) {
        if (col % 18 === 0) continue; // aisles
        const x = (col - (columns - 1) / 2) * SEAT_PITCH;
        seats.push({ position: [x, top + 0.42, z - 0.32] });
      }
    }
    return { risers, seats, nosings };
  }, [width]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Front fascia with the LED ribbon */}
      <mesh position={[0, FRONT_Y - 0.15, 0.05]}>
        <boxGeometry args={[width, 1.3, 0.3]} />
        <meshStandardMaterial color="#0b0e12" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[0, FRONT_Y - 0.12, 0.21]}>
        <planeGeometry args={[width - 0.2, 0.75]} />
        <meshBasicMaterial ref={ribbonRef} map={ribbon} toneMapped={false} />
      </mesh>
      {/* Soffit under the deck */}
      <mesh position={[0, FRONT_Y - 0.85, -ROWS * TREAD / 2]}>
        <boxGeometry args={[width, 0.2, ROWS * TREAD + 0.4]} />
        <meshStandardMaterial color="#14171b" roughness={0.9} />
      </mesh>
      <ArchitectureBatch parts={parts.risers} color="#1c2126" metalness={0} roughness={0.95} />
      <ArchitectureBatch parts={parts.nosings} color="#3b4148" metalness={0.1} roughness={0.8} />
      <Crowd seats={parts.seats} seed={seed} brightness={0.4} blockSize={160} {...crowd} />
      {phoneFlashes && <PhoneFlashes seats={parts.seats} seed={seed} />}
    </group>
  );
}

export default function UpperBowl({ ledTexture, crowd, phoneFlashes = false }) {
  return (
    <group>
      <UpperSection position={[-24.2, 0, 0]} rotationY={Math.PI / 2} width={64} ledTexture={ledTexture} crowd={crowd} seed={21} phoneFlashes={phoneFlashes} />
      <UpperSection position={[24.2, 0, 0]} rotationY={-Math.PI / 2} width={64} ledTexture={ledTexture} crowd={crowd} seed={22} phoneFlashes={phoneFlashes} />
      <UpperSection position={[0, 0, -33.4]} rotationY={0} width={46} ledTexture={ledTexture} crowd={crowd} seed={23} phoneFlashes={phoneFlashes} />
      <UpperSection position={[0, 0, 33.4]} rotationY={Math.PI} width={46} ledTexture={ledTexture} crowd={crowd} seed={24} phoneFlashes={phoneFlashes} />
    </group>
  );
}
