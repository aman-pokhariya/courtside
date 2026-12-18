import { FiCheck, FiRotateCcw, FiTarget, FiX } from 'react-icons/fi';
import { CHALLENGES, getChallengeProgress } from './courtChallenges.js';
import { ModalFrame } from './CourtModals.jsx';

export function ChallengeMenu({ onStart, onClose }) {
  return (
    <ModalFrame title="Shot Challenges" onClose={onClose}>
        <div className="grid gap-3">
          {Object.entries(CHALLENGES).map(([kind, mode]) => (
            <button type="button" key={kind} onClick={() => onStart(kind)} className="rounded-xl border border-white/15 bg-white/5 p-4 text-left transition hover:border-amber-300/70 hover:bg-amber-300/10 focus-visible:outline-2 focus-visible:outline-amber-300">
              <span className="block font-semibold text-white">{mode.name}</span>
              <span className="mt-1 block text-sm text-ink-200">{mode.description}</span>
            </button>
          ))}
        </div>
    </ModalFrame>
  );
}

export function ChallengePanel({ challenge, ready, hasBall, onOpenRack, onRestart, onEnd }) {
  const { name } = CHALLENGES[challenge.kind];
  const { count, goal, complete } = getChallengeProgress(challenge);
  const streakMode = challenge.kind === 'streak';
  const instruction = complete
    ? streakMode ? `Completed in ${challenge.attempts} shots.` : `${challenge.makes} of ${goal} free throws made.`
    : !hasBall ? 'Pick a project ball to play.'
      : ready ? 'Hold Shoot and release in the green zone.'
        : 'Walk onto the teal marker at the north end.';

  return (
    <section aria-label={`${name} progress`} className="pointer-events-auto mx-auto w-full max-w-sm rounded-xl border border-teal-300/40 bg-ink-950/90 px-4 py-3 shadow-xl backdrop-blur-md">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-display font-bold text-white">{complete ? <FiCheck className="text-teal-300" /> : <FiTarget className="text-teal-300" />}{name}</div>
        <button type="button" className="icon-btn size-8" aria-label="End challenge" onClick={onEnd}><FiX /></button>
      </div>
      <div className="mt-1 flex items-center gap-2 text-xs text-teal-200" aria-live="polite">
        <progress className="h-1.5 grow accent-teal-300" value={count} max={goal} aria-label={streakMode ? 'Consecutive makes' : 'Attempts taken'} />
        <span>{count}/{goal} {streakMode ? 'streak' : 'shots'}</span>
        {!streakMode && <span className="text-ink-300">• {challenge.makes} made</span>}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-ink-200">{!complete && streakMode && challenge.lastResult === 'missed' && 'Streak reset. '}{instruction}</p>
      {complete && <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={onRestart}><FiRotateCcw /> Play again</button>}
      {!complete && !hasBall && <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={onOpenRack}>Open Ball Rack</button>}
    </section>
  );
}

export function ChallengeSpot({ spot, ready }) {
  if (!spot) return null;
  return (
    <group position={spot.position}>
      <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[spot.radius - 0.09, spot.radius, 48]} />
        <meshBasicMaterial color={ready ? '#a5f3fc' : '#2dd4bf'} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[spot.radius - 0.09, 48]} />
        <meshBasicMaterial color="#14b8a6" transparent opacity={ready ? 0.3 : 0.13} depthWrite={false} />
      </mesh>
    </group>
  );
}
