// Everything drawn on top of the 3D view during a game: the score panel, the
// buttons, messages, the shot meter, keyboard help and touch controls.
import ShotMeter from './ShotMeter.jsx';
import TouchControls, { useCoarsePointer } from './TouchControls.jsx';

const CameraIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true"><rect x="2" y="6" width="13" height="12" rx="2.5" /><path d="m17 10.5 5-3.2v9.4l-5-3.2z" /></svg>
);
const PauseIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1.5" /><rect x="14" y="4" width="5" height="16" rx="1.5" /></svg>
);

const Key = ({ children }) => <span className="kbd">{children}</span>;
const Moving = () => <span><Key>W</Key><Key>A</Key><Key>S</Key><Key>D</Key> move · <Key>Shift</Key> sprint</span>;

// Keyboard help for the games on your own.
function ShootingHelp() {
  return (
    <>
      <Moving />
      <span><Key>Space</Key> hold &amp; release in the green</span>
      <span>Running at the rim: layup · with <Key>Shift</Key>: dunk</span>
      <span><Key>F</Key> fake · <Key>C</Key> step back</span>
      <span><Key>Q</Key><Key>E</Key> / drag: camera · <Key>V</Key> view</span>
      <span><Key>R</Key> recall ball · <Key>Esc</Key> pause</span>
    </>
  );
}

// ... and against others. The same keys do something else in defence. teams: you
// can pass and play another teammate.
export function DuelHelp({ defending, teams }) {
  const row = (on) => `flex flex-col gap-1.5 ${on ? 'text-white' : 'opacity-45'}`;
  return (
    <>
      <Moving />
      <span className={row(!defending)}>
        <span>Attack: <Key>Space</Key> shoot{teams && <> · <Key>E</Key> pass</>}</span>
        <span><Key>F</Key> fake · <Key>C</Key> step back</span>
      </span>
      <span className={row(defending)}><span>Defence: <Key>Space</Key> jump · <Key>F</Key> steal{teams && <> · <Key>Q</Key> switch</>}</span></span>
      <span><Key>V</Key> view · <Key>Esc</Key> pause</span>
    </>
  );
}

// panel: the score. hint: what to do now (hintActive: it's up to you).
// pointsOf: what a shot from here is worth, as text. touch: for the buttons on phones.
export default function GameHud({ panel, hint, hintActive = false, looseBall = false, meter, pointsOf, feedback, controls, showControls, help = <ShootingHelp />, touch, onPause, onFinish }) {
  const coarse = useCoarsePointer();

  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      {panel}

      {/* Buttons at the top right: in a row, or below each other on a narrow phone (the hoop is next to them) */}
      <div className="pointer-events-auto absolute top-3 right-3 flex flex-col-reverse items-end gap-2 sm:top-4 sm:right-4 sm:flex-row" data-hud="buttons">
        {onFinish && <button type="button" tabIndex={-1} onClick={onFinish} className="hud-btn px-3 text-xs">Finish</button>}
        <button type="button" tabIndex={-1} onClick={controls.nextView} className="hud-btn" title="Change camera (V)" aria-label="Change camera"><CameraIcon /></button>
        <button type="button" tabIndex={-1} onClick={onPause} className="hud-btn" title="Pause (Esc)" aria-label="Pause" data-testid="pause"><PauseIcon /></button>
      </div>

      {/* Messages + meter */}
      <div className="absolute bottom-52 left-1/2 flex w-full -translate-x-1/2 flex-col items-center gap-3 px-4 sm:bottom-6 sm:max-w-[calc(100%_-_23rem)] sm:px-0">
        {feedback.text && (
          <p key={feedback.id} className="rounded-xl bg-black/70 px-4 py-2 text-center text-sm font-semibold animate-fade-up">{feedback.text}</p>
        )}
        {looseBall && (
          <p className="rounded-full bg-amber-500/90 px-4 py-1 text-xs font-black tracking-widest text-black">LOOSE BALL · RUN TO IT OR PRESS R</p>
        )}
        {hint && (
          <p className={`rounded-full px-3.5 py-1 text-center text-[11px] font-bold tracking-widest uppercase ${hintActive ? 'bg-gold text-black' : 'bg-black/60 text-white/90'}`} data-testid="hint">{hint}</p>
        )}
        <ShotMeter meter={meter} pointsOf={pointsOf} />
      </div>

      {/* Keyboard help */}
      {showControls && !coarse && (
        <div className="absolute bottom-6 left-4 hidden flex-col gap-1.5 rounded-2xl hud-panel p-3 text-[11px] text-ink-300 lg:flex" data-hud="help">
          {help}
        </div>
      )}

      <TouchControls coarse={coarse} controls={controls} {...touch} />
    </div>
  );
}
