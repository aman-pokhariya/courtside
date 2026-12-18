// Your projects as planets orbiting the Earth, in 3D (Part 19).
// Your first CSS project was a moon circling the Earth; this is its 3D sequel.
//
// React Three Fiber lets us describe a three.js scene with JSX: <mesh> is a
// 3D object, made of a shape (<sphereGeometry>) and a material that decides how
// light falls on it. useFrame runs a function on every frame, about 60 times a
// second, which is where the planets move.
import { OrbitControls, Stars } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import * as THREE from 'three';
import { useFx } from '../fx/fxStore.js';

// The same colours as the site's charts, in the same order (see index.css).
const PLANET_COLORS = ['#d95926', '#3987e5', '#199e70', '#9085e9', '#c98500', '#d55181'];

function seededRandom(seed) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

// Paints a little Earth on a 2D canvas: blue sea, a few green and sandy
// continents, wisps of cloud. three.js then wraps the picture around a sphere.
function makeEarthTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const random = seededRandom(7);

  const sea = context.createLinearGradient(0, 0, 0, 256);
  sea.addColorStop(0, '#2f6fa3');
  sea.addColorStop(0.5, '#1d5c8f');
  sea.addColorStop(1, '#2f6fa3');
  context.fillStyle = sea;
  context.fillRect(0, 0, 512, 256);

  for (let continent = 0; continent < 9; continent += 1) {
    const x = random() * 512;
    const y = 50 + random() * 156;
    context.fillStyle = random() > 0.3 ? '#3f8f5a' : '#c9b37a';
    for (let blob = 0; blob < 16; blob += 1) {
      context.beginPath();
      context.arc(x + (random() - 0.5) * 90, y + (random() - 0.5) * 50, 6 + random() * 18, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.fillStyle = 'rgba(255, 255, 255, 0.85)';
  context.fillRect(0, 0, 512, 12); // polar ice
  context.fillRect(0, 244, 512, 12);
  context.fillStyle = 'rgba(255, 255, 255, 0.35)';
  for (let cloud = 0; cloud < 22; cloud += 1) {
    context.beginPath();
    context.ellipse(random() * 512, random() * 256, 20 + random() * 40, 4 + random() * 6, 0, 0, Math.PI * 2);
    context.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function Earth({ spin }) {
  const earth = useRef(null);
  const texture = useMemo(makeEarthTexture, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame((state, delta) => {
    if (spin) earth.current.rotation.y += delta * 0.15;
  });
  return (
    <group>
      <mesh ref={earth} rotation={[0.2, 0, 0.41]}>
        <sphereGeometry args={[1.6, 64, 64]} />
        <meshStandardMaterial map={texture} roughness={0.8} />
      </mesh>
      {/* the thin glowing atmosphere */}
      <mesh scale={1.08}>
        <sphereGeometry args={[1.6, 48, 48]} />
        <meshBasicMaterial color="#7cc4f2" transparent opacity={0.12} side={THREE.BackSide} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
}

function Moon({ spin }) {
  const pivot = useRef(null);
  useFrame((state, delta) => {
    if (spin) pivot.current.rotation.y += delta * 0.6;
  });
  return (
    <group ref={pivot} rotation={[0.25, 0, 0]}>
      <mesh position={[2.8, 0, 0]}>
        <sphereGeometry args={[0.38, 32, 32]} />
        <meshStandardMaterial color="#d8d3c4" roughness={1} />
      </mesh>
    </group>
  );
}

// A faint circle showing a planet's path.
function OrbitRing({ radius, tilt }) {
  const points = useMemo(
    () => Array.from({ length: 129 }, (_, index) => new THREE.Vector3(Math.cos((index / 128) * Math.PI * 2) * radius, 0, Math.sin((index / 128) * Math.PI * 2) * radius)),
    [radius],
  );
  const geometry = useMemo(() => new THREE.BufferGeometry().setFromPoints(points), [points]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineLoop geometry={geometry} rotation={[tilt, 0, 0]}>
      <lineBasicMaterial color="#ffffff" transparent opacity={0.12} />
    </lineLoop>
  );
}

function Planet({ project, color, radius, tilt, speed, startAngle, spin, onOpen, onHover, register }) {
  const pivot = useRef(null);
  const [hovered, setHovered] = useState(false);
  const size = project.featured ? 0.62 : 0.42;

  useFrame((state, delta) => {
    // Pause a planet while you point at it, so it's easy to click.
    if (spin && !hovered) pivot.current.rotation.y += delta * speed;
  });

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : '';
    // Only clear the highlight if it is still ours: another planet may already have taken it.
    onHover((current) => (hovered ? project._id : current === project._id ? null : current));
    return () => {
      document.body.style.cursor = '';
    };
  }, [hovered, onHover, project._id]);

  return (
    <group rotation={[tilt, 0, 0]}>
      <group ref={pivot} rotation={[0, startAngle, 0]}>
        <mesh
          ref={(mesh) => register(project._id, mesh)}
          position={[radius, 0, 0]}
          scale={hovered ? 1.25 : 1}
          onPointerOver={(event) => {
            event.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={() => setHovered(false)}
          onClick={(event) => {
            event.stopPropagation();
            onOpen(project);
          }}
        >
          <sphereGeometry args={[size, 32, 32]} />
          <meshStandardMaterial color={color} roughness={0.55} emissive={color} emissiveIntensity={hovered ? 0.55 : 0.18} />
        </mesh>
      </group>
    </group>
  );
}

// The planet names are ordinary HTML on top of the canvas. On every frame each
// planet's 3D position is "projected" to a point on the flat screen, and its
// name is moved there. Writing the style directly skips React, which matters
// when it happens 60 times a second.
function LabelMover({ planets, labels }) {
  const point = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const [id, mesh] of planets.current) {
      const label = labels.current.get(id);
      if (!label) continue;
      mesh.getWorldPosition(point);
      point.y += mesh.geometry.parameters.radius + 0.3; // just above the planet
      point.project(camera); // now x and y go from -1 to 1 across the screen
      const x = (point.x * 0.5 + 0.5) * size.width;
      const y = (-point.y * 0.5 + 0.5) * size.height;
      label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      label.style.opacity = point.z < 1 ? '1' : '0'; // hidden if it's behind the camera
    }
  });
  return null;
}

export default function ProjectOrbit({ projects }) {
  const navigate = useNavigate();
  const reduceMotion = useFx().calm; // calm mode or the system's "reduce motion"
  const box = useRef(null);
  const [visible, setVisible] = useState(true);
  const [hoveredId, setHoveredId] = useState(null);
  const isTouch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

  // The planet objects and their name tags, by project id, for LabelMover.
  const planetMeshes = useRef(new Map());
  const labelElements = useRef(new Map());
  const registerPlanet = useCallback((id, mesh) => (mesh ? planetMeshes.current.set(id, mesh) : planetMeshes.current.delete(id)), []);
  const registerLabel = (id) => (element) => (element ? labelElements.current.set(id, element) : labelElements.current.delete(id));

  // Stop drawing frames while the 3D view is scrolled out of sight, to save battery.
  useEffect(() => {
    // The last entry is the newest one (a call can bring several).
    const observer = new IntersectionObserver((entries) => setVisible(entries.at(-1).isIntersecting));
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const planets = useMemo(() => {
    const random = seededRandom(11);
    return projects.map((project, index) => ({
      project,
      color: PLANET_COLORS[index % PLANET_COLORS.length],
      radius: 4.3 + index * 1.25,
      tilt: (random() - 0.5) * 0.35,
      speed: 0.28 / (1 + index * 0.35), // farther planets move more slowly, like real ones
      startAngle: (index / Math.max(projects.length, 1)) * Math.PI * 2,
    }));
  }, [projects]);

  const farthest = planets.at(-1)?.radius ?? 5;
  const spin = !reduceMotion;

  return (
    <div ref={box} className="relative h-[520px] overflow-hidden rounded-2xl border border-white/10 bg-[radial-gradient(ellipse_at_center,#0d1a33,#04060d_70%)]">
      <Canvas camera={{ position: [0, farthest * 0.55 + 2, farthest + 6], fov: 45 }} dpr={[1, 2]} frameloop={visible ? 'always' : 'never'}>
        <ambientLight intensity={0.35} />
        <directionalLight position={[8, 4, 6]} intensity={2.4} color="#fff1dc" />
        <Stars radius={60} depth={40} count={2000} factor={3} fade speed={spin ? 0.6 : 0} />
        <Earth spin={spin} />
        <Moon spin={spin} />
        {planets.map((planet) => (
          <group key={planet.project._id}>
            <OrbitRing radius={planet.radius} tilt={planet.tilt} />
            <Planet {...planet} spin={spin} onOpen={(project) => navigate(`/projects/${project.slug}`)} onHover={setHoveredId} register={registerPlanet} />
          </group>
        ))}
        <LabelMover planets={planetMeshes} labels={labelElements} />
        {/* Drag to look around. Zooming is off so scrolling the page still scrolls the page. */}
        <OrbitControls enablePan={false} enableZoom={false} enableRotate={!isTouch} autoRotate={spin} autoRotateSpeed={0.35} />
      </Canvas>

      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {projects.map((project) => (
          <span
            key={project._id}
            ref={registerLabel(project._id)}
            style={{ opacity: 0 }}
            className={`absolute top-0 left-0 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap backdrop-blur transition-colors ${
              hoveredId === project._id ? 'border-[#ffc94d] bg-[#0a1016]/90 text-[#ffc94d]' : 'border-[#ffffff]/20 bg-[#0a1016]/70 text-[#e9eff5]'
            }`}
          >
            {project.title}
          </span>
        ))}
      </div>

      <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs text-[#aebccb]">
        {isTouch ? 'Tap a planet to open the project.' : 'Drag to look around. Click a planet to open the project.'}
      </p>

      {/* The same projects as plain links, for screen readers and keyboards */}
      <ul className="sr-only">
        {projects.map((project) => (
          <li key={project._id}>
            <Link to={`/projects/${project.slug}`}>{project.title}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
