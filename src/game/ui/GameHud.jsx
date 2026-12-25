// Everything drawn on top of the 3D view during a game: the score panel, the
// buttons, messages, the shot meter, keyboard help and touch controls.
import { useSignal } from '../state/signal.js';
import AimDot from './AimDot.jsx';
import ShotMeter from './ShotMeter.jsx';
import TouchControls, { useCoarsePointer } from './TouchControls.jsx';

const CameraIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true"><rect x="2" y="6" width="13" height="12" rx="2.5" /><path d="m17 10.5 5-3.2v9.4l-5-3.2z" /></svg>
);
const PauseIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1.5" /><rect x="14" y="4" width="5" height="16" rx="1.5" /></svg>
);
// side: the button that is meant, 'left' or 'right'
const MouseIcon = ({ side }) => (
  <svg viewBox="0 0 16 22" className="inline-block h-5 w-3.5 align-middle" role="img" aria-label={side ? `${side} mouse button` : 'mouse'}>
    {side && <path d={side === 'left' ? 'M7.4 1.2v8H1.2V8a6.6 6.6 0 0 1 6.2-6.8z' : 'M8.6 1.2v8h6.2V8a6.6 6.6 0 0 0-6.2-6.8z'} fill="#ffb703" />}
    <path d="M8 1a7 7 0 0 1 7 7v6a7 7 0 0 1-14 0V8a7 7 0 0 1 7-7zM1 9.4h14M8 1v8.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

const Key = ({ children }) => <span className="kbd">{children}</span>;
const Left = () => <MouseIcon side="left" />;
const Right = () => <MouseIcon side="right" />;
const Moving = () => <span><Key>W</Key><Key>A</Key><Key>S</Key><Key>D</Key> move · <Key>Shift</Key> sprint</span>;

// Help for the games on your own. hasMouse: the game has caught the mouse, so
// its buttons work.
function ShootingHelp({ mouse }) {
  const hasMouse = useSignal(mouse);
  return (
    <>
      <Moving />
      <span>{hasMouse && <><Left /> or </>}<Key>Space</Key> hold &amp; release in the green</span>
      <span>{hasMouse && <><Right /> or </>}<Key>X</Key> change hands</span>
      <span>Running at the rim: layup · with <Key>Shift</Key>: dunk</span>
      <span><Key>F</Key> fake · <Key>C</Key> step back · <Key>R</Key> recall ball</span>
      <span>{hasMouse ? 'Mouse: look' : <><Key>Q</Key><Key>E</Key> / drag: camera</>} · <Key>V</Key> view · <Key>Esc</Key> pause</span>
    </>
  );
}

// ... and against others. The same buttons do something else in defence. teams:
// you can pass and play another teammate.
export function DuelHelp({ defending, teams, mouse }) {
  const hasMouse = useSignal(mouse);
  const row = (on) => `flex flex-col gap-1.5 ${on ? 'text-white' : 'opacity-45'}`;
  return (
    <>
      <Moving />
      <span className={row(!defending)}>
        <span>Attack: {hasMouse && <><Left /> or </>}<Key>Space</Key> shoot{teams && <> · <Key>E</Key> pass</>}</span>
        <span>{hasMouse && <><Right /> or </>}<Key>X</Key> change hands · <Key>F</Key> fake · <Key>C</Key> step back</span>
      </span>
      <span className={row(defending)}>
        <span>Defence: {hasMouse ? <><Left /> with the dot on the ball: steal</> : <><Key>F</Key> steal</>}</span>
        <span>{hasMouse && <><Right /> or </>}<Key>Space</Key> jump{teams && <> · <Key>Q</Key> switch</>}</span>
      </span>
      <span>{hasMouse && 'Mouse: look · '}<Key>V</Key> view · <Key>Esc</Key> pause</span>
    </>
  );
}

// panel: the score. hint: what to do now (hintActive: it's up to you).
// pointsOf: what a shot from here is worth, as text. touch: for the buttons on
// phones. mouse: signal, has the game caught the mouse?
export default function GameHud({ panel, hint, hintActive = false, looseBall = false, meter, pointsOf, feedback, controls, mouse, showControls, help = <ShootingHelp mouse={mouse} />, touch, onPause, onFinish }) {
  const coarse = useCoarsePointer();
  const hasMouse = useSignal(mouse);
  const { court } = controls;

  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      <AimDot court={court} />
      {panel}

      {/* Buttons at the top right: in a row, or below each other on a narrow phone
          (the hoop is next to them). Without a cursor nobody can click them: then
          they show the key. */}
      <div className="pointer-events-auto absolute top-3 right-3 flex flex-col-reverse items-end gap-2 sm:top-4 sm:right-4 sm:flex-row" data-hud="buttons">
        {onFinish && !hasMouse && <button type="button" tabIndex={-1} onClick={onFinish} className="hud-btn px-3 text-xs">Finish</button>}
        <button type="button" tabIndex={-1} onClick={controls.nextView} className="hud-btn" title="Change camera (V)" aria-label="Change camera">{hasMouse ? <span className="flex items-center gap-1.5 px-2.5 text-xs"><CameraIcon />V</span> : <CameraIcon />}</button>
        <button type="button" tabIndex={-1} onClick={onPause} className="hud-btn" title="Pause (Esc)" aria-label="Pause" data-testid="pause">{hasMouse ? <span className="flex items-center gap-1.5 px-2.5 text-xs"><PauseIcon />Esc</span> : <PauseIcon />}</button>
      </div>

      {/* Messages + meter */}
      <div className="absolute bottom-52 left-1/2 flex w-full -translate-x-1/2 flex-col items-center gap-3 px-4 sm:bottom-6 sm:max-w-[calc(100%_-_23rem)] sm:px-0">
        {feedback.text && (
          <p key={feedback.id} className="rounded-xl bg-black/70 px-4 py-2 text-center text-sm font-semibold animate-fade-up">{feedback.text}</p>
        )}
        {!coarse && !hasMouse && controls.canCatch && (
          <p className="flex items-center gap-2 rounded-full bg-white/90 px-4 py-1.5 text-xs font-bold text-black" data-testid="click-to-look"><MouseIcon side="left" /> Click the court to look around with the mouse</p>
        )}
        {looseBall && (
          <p className="rounded-full bg-amber-500/90 px-4 py-1 text-xs font-black tracking-widest text-black">LOOSE BALL · RUN TO IT OR {coarse ? 'TAP BALL' : 'PRESS R'}</p>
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
