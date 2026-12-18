import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useQuery } from '@tanstack/react-query';
import { Component, useMemo, useRef } from 'react';
import { FiRotateCcw, FiRotateCw } from 'react-icons/fi';
import ReactMarkdown from 'react-markdown';
import { Vector3 } from 'three';
import { fetchProject } from '../../api/public.js';
import TechIcon from '../../components/TechIcon.jsx';
import { cloudinaryImage } from '../../lib/images.js';
import BasketballMesh from './BasketballMesh.jsx';

const BALL_CAMERA = { position: [0, 0.4, 3.6], fov: 43 };
const ORBIT_AXIS = new Vector3(0, 1, 0);

export function useCourtProjectDetails(project) {
  const slug = project?.slug;
  return useQuery({
    queryKey: ['project', slug],
    queryFn: () => fetchProject(slug),
    enabled: Boolean(slug),
  });
}

export function ProjectTechStack({ techStack }) {
  if (!techStack?.length) return null;

  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Technology stack">
      {[...new Set(techStack)].map((tech) => (
        <li key={tech} className="chip">
          <TechIcon name={tech} className="size-3.5 text-accent" />
          {tech}
        </li>
      ))}
    </ul>
  );
}

class BallRenderBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function BallPreview({ ball }) {
  const controls = useRef(null);

  function rotateBall(direction) {
    const orbit = controls.current;
    if (!orbit) return;
    orbit.object.position.applyAxisAngle(ORBIT_AXIS, direction * Math.PI / 6);
    orbit.update();
  }

  const fallback = (
    <div className="grid h-full place-content-center gap-3 px-4 text-center text-sm text-slate-200">
      <span className="mx-auto size-12 rounded-full border-2 border-white/20" style={{ background: ball.color }} />
      <p>3D preview is unavailable on this device.</p>
    </div>
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950">
      <div className="relative h-52 touch-none bg-[radial-gradient(ellipse_at_48%_38%,#29394b,#0a1421_65%,#050912)] sm:h-64" aria-label={`${ball.label} basketball preview`} role="group">
        <BallRenderBoundary fallback={fallback}>
          <Canvas camera={BALL_CAMERA} dpr={[1, 1.5]} frameloop="demand" fallback={fallback}>
            <ambientLight intensity={0.45} />
            <directionalLight position={[3, 4, 3]} intensity={2.6} color="#ffead0" />
            <directionalLight position={[-3, -1, 2]} intensity={0.9} color="#a4c7f3" />
            <Environment resolution={64} frames={1}>
              <Lightformer position={[2, 3, 1]} target={[0, 0, 0]} scale={[3, 2, 1]} intensity={3} />
              <Lightformer position={[-3, 0, 1]} target={[0, 0, 0]} scale={[2, 3, 1]} intensity={2} color="#accdf4" />
              <Lightformer position={[0, 2, -3]} target={[0, 0, 0]} scale={[2, 1, 1]} intensity={4} color="#ffe1ab" />
            </Environment>
            <BasketballMesh tier={ball.tier} radius={0.84} />
            <OrbitControls ref={controls} enablePan={false} minDistance={2.35} maxDistance={5} />
          </Canvas>
        </BallRenderBoundary>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-white/10 px-3 py-2">
        <p className="text-xs text-slate-300">Drag to rotate. Scroll or pinch to zoom.</p>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" className="icon-btn size-8 text-slate-200" onClick={() => rotateBall(1)} aria-label="Rotate ball left">
            <FiRotateCcw className="size-3.5" />
          </button>
          <button type="button" className="icon-btn size-8 text-slate-200" onClick={() => rotateBall(-1)} aria-label="Rotate ball right">
            <FiRotateCw className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function keepMarkdownImages({ coverUrl }) {
  return (tree) => {
    const definitions = new Map();
    const entries = [];

    function visit(node) {
      if (node.type === 'image' || node.type === 'imageReference') entries.push(node);
      if (node.type === 'definition') definitions.set(node.identifier, node);
      node.children?.forEach(visit);
    }

    visit(tree);
    const images = new Map();
    for (const entry of entries) {
      const source = entry.type === 'imageReference' ? definitions.get(entry.identifier) : entry;
      if (source?.url && source.url !== coverUrl && !images.has(source.url)) {
        images.set(source.url, { type: 'image', url: source.url, title: source.title, alt: entry.alt });
      }
    }
    tree.children = [...images.values()].map((image) => ({ type: 'paragraph', children: [image] }));
  };
}

function Screenshot({ src, alt, title }) {
  if (!src) return null;

  return (
    <a href={src} target="_blank" rel="noopener noreferrer" className="group block overflow-hidden rounded-xl border border-white/10 bg-ink-900 hover:border-accent/60">
      <img src={cloudinaryImage(src, 'c_limit,w_800,f_auto,q_auto')} alt={alt || 'Open project screenshot'} title={title} loading="lazy" className="aspect-video w-full object-contain" />
    </a>
  );
}

const galleryElements = { p: ({ children }) => children, img: Screenshot };

export function ProjectScreenshots({ project, compact = false }) {
  const coverUrl = project.coverImage?.url;
  const imagePlugins = useMemo(() => [[keepMarkdownImages, { coverUrl }]], [coverUrl]);

  return (
    <div className={`grid gap-2 empty:hidden ${compact ? 'max-h-48 overflow-y-auto' : 'sm:grid-cols-2'}`}>
      {coverUrl && <Screenshot src={coverUrl} alt={`Open screenshot of ${project.title}`} />}
      {project.description && (
        <ReactMarkdown remarkPlugins={imagePlugins} components={galleryElements}>
          {project.description}
        </ReactMarkdown>
      )}
    </div>
  );
}
