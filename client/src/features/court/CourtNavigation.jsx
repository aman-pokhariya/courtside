import { useEffect, useId, useRef } from 'react';
import {
  FiActivity,
  FiArrowRight,
  FiAward,
  FiBriefcase,
  FiLayers,
  FiMapPin,
  FiMessageCircle,
  FiNavigation,
  FiTarget,
  FiUser,
  FiX,
} from 'react-icons/fi';
import { COURT_BOUNDS, COURT_HOTSPOTS, COURT_PLAY_AREA, HOOPS, PLAYER_START, RACK_POS, RACK_TRIGGER_RADIUS } from './courtConfig.js';

const DESTINATION_DETAILS = {
  about: { label: 'Center Court', detail: 'About Aman', Icon: FiUser },
  skills: { label: 'Strategy Whiteboard', detail: 'Skills', Icon: FiTarget },
  journey: { label: 'Team Bench', detail: 'Experience and education', Icon: FiBriefcase },
  certificates: { label: 'Trophy Case', detail: 'Achievements', Icon: FiAward },
  press: { label: "Scorer’s Table", detail: 'Blog and contact', Icon: FiMessageCircle },
  jumbotron: { label: 'Arena Stats Desk', detail: 'Live stats', Icon: FiActivity },
};

export const WAYPOINTS = [
  { id: 'rack', label: 'Ball Rack', detail: 'Projects', Icon: FiLayers, position: RACK_POS, radius: RACK_TRIGGER_RADIUS, accent: '#f0a500' },
  ...COURT_HOTSPOTS.filter((spot) => !spot.secret).map((spot) => ({
    ...spot,
    label: spot.title,
    detail: spot.subtitle,
    Icon: FiMapPin,
    ...DESTINATION_DETAILS[spot.id],
  })),
];

export function createTourStops(projects = []) {
  const featured = projects.find((project) => project.featured) ?? projects[0];
  return [
    ...(featured ? [{
      title: featured.title,
      description: 'Explore a featured build in the film room.',
      destinationId: 'rack',
      project: featured,
    }] : []),
    {
      title: 'Experience and education',
      description: 'Visit the team bench for roles, education and career milestones.',
      destinationId: 'journey',
      hotspotId: 'journey',
    },
    {
      title: 'Get in touch',
      description: 'Head to the scorer’s table for the contact form and writing.',
      destinationId: 'press',
      hotspotId: 'press',
    },
  ];
}

const MAP_HALF_WIDTH = COURT_BOUNDS.maxX + 3;
const MAP_HALF_LENGTH = COURT_BOUNDS.maxZ + 2.8;
const COURT_WIDTH = 100 * COURT_PLAY_AREA.halfW / MAP_HALF_WIDTH;
const COURT_LENGTH = 100 * COURT_PLAY_AREA.halfL / MAP_HALF_LENGTH;
const MAP_START = { x: PLAYER_START[0], z: PLAYER_START[2] };
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function mapPoint(x, z) {
  return { x: 50 + (x / MAP_HALF_WIDTH) * 50, y: 50 + (z / MAP_HALF_LENGTH) * 50 };
}

function positionStyle(point) {
  return { left: `${point.x}%`, top: `${point.y}%` };
}

function getDirections(waypoint, playerPosition) {
  const [x, , z] = waypoint.position;
  const dx = x - playerPosition.x;
  const dz = z - playerPosition.z;
  const distance = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, -dz);
  const bearing = COMPASS[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
  const arrived = distance <= (waypoint.radius ?? 1.5);
  return { distance, bearing, arrived };
}

function MapCourtLines() {
  return (
    <div
      aria-hidden="true"
      className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden border border-amber-100/75 bg-[#b07e4b] shadow-inner"
      style={{
        width: `${COURT_WIDTH}%`,
        height: `${COURT_LENGTH}%`,
        backgroundImage: 'repeating-linear-gradient(90deg, #fff0 0 8px, #4225 9px, #fff0 10px), linear-gradient(110deg, #966037, #c28f57 50%, #ac7345)',
      }}
    >
      <div className="absolute inset-x-0 top-1/2 h-px bg-amber-100/75" />
      <div className="absolute top-1/2 left-1/2 aspect-square w-1/3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-100/75 bg-[#2d3440]/30" />
      {HOOPS.map(({ id, rim }) => {
        const north = rim[2] < 0;
        return (
          <div key={id} className={`absolute left-1/2 h-[29%] w-[80%] -translate-x-1/2 ${north ? 'top-0' : 'bottom-0 rotate-180'}`}>
            <div className="absolute inset-x-0 top-0 h-full rounded-b-[50%] border-x border-b border-amber-100/75" />
            <div className="absolute top-0 left-1/2 h-[60%] w-[38%] -translate-x-1/2 border-x border-b border-amber-100/75 bg-[#2d3440]/55">
              <div className="absolute top-[17%] left-1/2 aspect-square w-[18%] -translate-x-1/2 rounded-full border border-amber-100/75" />
            </div>
            <div className="absolute top-[60%] left-1/2 aspect-square w-[38%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-100/75" />
          </div>
        );
      })}
    </div>
  );
}

function ArenaDiagram({ playerPosition, waypoint, onSelectWaypoint }) {
  const player = mapPoint(playerPosition.x, playerPosition.z);
  const target = waypoint && mapPoint(waypoint.position[0], waypoint.position[2]);
  const offsetX = target ? target.x - player.x : 0;
  const offsetY = target ? (target.y - player.y) * (MAP_HALF_LENGTH / MAP_HALF_WIDTH) : 0;
  return (
    <div
      className="relative mx-auto w-full max-w-60 overflow-hidden rounded-xl border border-[#718198]/45 bg-[#111c28] shadow-inner"
      style={{ aspectRatio: `${MAP_HALF_WIDTH} / ${MAP_HALF_LENGTH}` }}
      role="group"
      aria-label="Overhead view of the arena, north at the top"
    >
      <div aria-hidden="true" className="absolute inset-2 rounded-lg border border-dashed border-[#536177]/55" />
      <MapCourtLines />
      <div className="absolute top-1 left-1/2 -translate-x-1/2 rounded bg-[#111c28] px-1 font-mono text-[10px] font-bold text-[#e9eff5]" aria-hidden="true">N</div>
      {target && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute origin-left border-t-2 border-dashed border-amber-100/80"
          style={{ ...positionStyle(player), width: `${Math.hypot(offsetX, offsetY)}%`, transform: `rotate(${Math.atan2(offsetY, offsetX)}rad)` }}
        />
      )}
      {WAYPOINTS.map((destination) => {
        const selected = waypoint?.id === destination.id;
        const Icon = destination.Icon;
        return (
          <button
            key={destination.id}
            type="button"
            tabIndex={-1}
            aria-label={destination.label}
            aria-pressed={selected}
            title={destination.label}
            onClick={() => onSelectWaypoint(destination)}
            className={`absolute grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border bg-[#111c28] shadow-lg transition hover:scale-110 ${selected ? 'z-10 ring-2 ring-amber-200' : ''}`}
            style={{ ...positionStyle(mapPoint(destination.position[0], destination.position[2])), borderColor: destination.accent, color: destination.accent }}
          >
            <Icon className="size-4" aria-hidden="true" />
          </button>
        );
      })}
      <span
        className="pointer-events-none absolute z-20 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#142d46] bg-[#a3e9ff] ring-2 ring-[#a3e9ff]/55"
        style={positionStyle(player)}
        title="You"
        aria-hidden="true"
      />
    </div>
  );
}

export function ArenaMap({ open, onClose, playerPosition = MAP_START, waypoint, onSelectWaypoint, onClearWaypoint }) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="glass m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-auto border border-white/15 bg-ink-950 p-4 text-ink-100 shadow-2xl backdrop:bg-black/65 sm:p-6"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        const outside = event.clientX < bounds.left || event.clientX > bounds.right
          || event.clientY < bounds.top || event.clientY > bounds.bottom;
        if (outside) onClose();
      }}
    >
      <header className="mb-4 flex items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 id={titleId} className="font-display text-2xl font-bold">Arena map</h2>
          <p className="mt-1 text-sm text-ink-300">Pick a destination to place a waypoint on the court.</p>
        </div>
        <button type="button" onClick={onClose} className="icon-btn shrink-0" aria-label="Close arena map" autoFocus>
          <FiX className="size-5" aria-hidden="true" />
        </button>
      </header>
      <div className="grid items-start gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div>
          <ArenaDiagram playerPosition={playerPosition} waypoint={waypoint} onSelectWaypoint={onSelectWaypoint} />
          <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-ink-300">
            <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-sky-400" aria-hidden="true" /> You</span>
            {waypoint && <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-amber-400" aria-hidden="true" /> Waypoint</span>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-1" role="group" aria-label="Arena destinations">
          {WAYPOINTS.map((destination) => {
            const Icon = destination.Icon;
            const selected = waypoint?.id === destination.id;
            return (
              <button
                key={destination.id}
                type="button"
                aria-pressed={selected}
                className={`flex min-w-0 items-start gap-2 rounded-lg border p-2 text-left transition sm:items-center sm:gap-3 ${selected ? 'border-accent/65 bg-accent/10' : 'border-white/10 bg-ink-850 hover:border-accent/50'}`}
                onClick={() => onSelectWaypoint(destination)}
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-md bg-ink-950 text-accent sm:size-8"><Icon aria-hidden="true" /></span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold sm:text-sm">{destination.label}</span>
                  <span className="block text-[11px] text-ink-300 sm:text-xs">{destination.detail}</span>
                </span>
                {selected && <FiMapPin className="ml-auto hidden shrink-0 text-accent sm:block" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>
      {waypoint && (
        <footer className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
          <p className="flex items-center gap-2 text-sm text-ink-200"><FiMapPin className="shrink-0 text-accent" aria-hidden="true" /> {waypoint.label}</p>
          <button type="button" onClick={onClearWaypoint} className="btn btn-ghost btn-sm shrink-0">Clear waypoint</button>
        </footer>
      )}
    </dialog>
  );
}

export function WaypointHud({ waypoint, playerPosition = MAP_START, onClearWaypoint }) {
  if (!waypoint) return null;
  const { distance, bearing, arrived } = getDirections(waypoint, playerPosition);
  return (
    <div className="glass pointer-events-auto inline-flex max-w-full items-center gap-2 border border-accent/35 bg-ink-950/90 py-1 pr-1 pl-3 text-xs text-ink-100 shadow-lg">
      <FiNavigation className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
      <span className="truncate font-semibold">{waypoint.label}</span>
      <span className="shrink-0 text-ink-300">{arrived ? 'Reached' : `${Math.ceil(distance)} m · ${bearing}`}</span>
      <button type="button" onClick={onClearWaypoint} className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-white/10" aria-label="Clear waypoint" title="Clear waypoint">
        <FiX className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function ignoreRaycast() {}

export function WaypointMarker({ waypoint }) {
  if (!waypoint) return null;
  const [x, , z] = waypoint.position;
  return (
    <group position={[x, 0.043, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={ignoreRaycast}>
        <ringGeometry args={[0.63, 0.73, 32]} />
        <meshBasicMaterial color="#ffe082" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={ignoreRaycast}>
        <circleGeometry args={[0.61, 32]} />
        <meshBasicMaterial color="#ffb84d" transparent opacity={0.16} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.73, 0]} raycast={ignoreRaycast}>
        <cylinderGeometry args={[0.025, 0.025, 1.46, 8]} />
        <meshBasicMaterial color="#ffce7a" transparent opacity={0.42} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.67, 0]} rotation={[Math.PI, 0, 0]} raycast={ignoreRaycast}>
        <coneGeometry args={[0.15, 0.3, 8]} />
        <meshBasicMaterial color="#ffce7a" toneMapped={false} />
      </mesh>
    </group>
  );
}

export function TourPanel({ stop, index, total, onOpenStop, onNext, onSkip }) {
  if (!stop) return null;
  const waypoint = WAYPOINTS.find((destination) => destination.id === stop.destinationId);
  return (
    <section className="glass pointer-events-auto w-full max-w-sm border border-accent/35 bg-ink-950/95 p-3 text-ink-100 shadow-xl sm:p-4" aria-label="Guided portfolio tour">
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-accent" aria-live="polite">
          <FiNavigation aria-hidden="true" /> Tour · {index + 1} of {total}
        </p>
        <button type="button" onClick={onSkip} className="rounded text-xs font-semibold text-ink-300 hover:text-ink-100">Skip tour</button>
      </div>
      <h2 className="mt-1 font-display text-base font-bold">{stop.title}</h2>
      <p className="mt-0.5 text-xs leading-relaxed text-ink-300">{stop.description}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onOpenStop(stop)} className="btn btn-primary btn-sm">Open stop</button>
        <button type="button" onClick={onNext} className="btn btn-ghost btn-sm">
          {index + 1 === total ? 'Finish' : 'Next'} <FiArrowRight aria-hidden="true" />
        </button>
        {waypoint && <span className="ml-auto flex items-center gap-1 text-[11px] text-ink-300"><FiMapPin className="text-accent" aria-hidden="true" /> {waypoint.label}</span>}
      </div>
    </section>
  );
}
