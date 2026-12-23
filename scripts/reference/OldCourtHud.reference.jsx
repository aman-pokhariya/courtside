// HUD overlay for the 3D basketball court: scorebug, controls hint, power bar, proximity prompt, Classic View switch, and mobile joystick.
import { useRef } from 'react';
import { FiCamera, FiCompass, FiGrid, FiHelpCircle, FiLayers, FiMap, FiRefreshCw, FiTarget, FiVolume2, FiVolumeX, FiZap } from 'react-icons/fi';
import { getBallTierMeta } from '../../lib/constants.js';
import { fx, useFx } from '../fx/fxStore.js';
import { SECRET_IDS } from './courtConfig.js';

function VirtualJoystick({ touchInputRef }) {
  const padRef = useRef(null);
  const knobRef = useRef(null);

  const updateStick = (clientX, clientY) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width / 2 - 14;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    touchInputRef.current.x = dx / maxR;
    touchInputRef.current.y = dy / maxR;
    if (knobRef.current) knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  const resetStick = () => {
    touchInputRef.current.x = 0;
    touchInputRef.current.y = 0;
    if (knobRef.current) knobRef.current.style.transform = 'translate(0px, 0px)';
  };

  return (
    <div
      ref={padRef}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        updateStick(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (e.buttons > 0 || e.pointerType === 'touch') updateStick(e.clientX, e.clientY);
      }}
      onPointerUp={resetStick}
      onPointerCancel={resetStick}
      className="pointer-events-auto relative grid size-24 touch-none place-items-center rounded-full border border-white/25 bg-ink-950/60 backdrop-blur-md md:hidden"
      aria-label="Move player joystick"
    >
      <div ref={knobRef} className="size-10 rounded-full bg-amber-400/90 shadow-lg" />
    </div>
  );
}

export default function CourtHud({
  heldProject,
  nearbyHotspot,
  nearbyStaff,
  nearRack,
  looseBall,
  chargePower,
  isCharging,
  shotPending,
  challengeActive,
  shotsMade,
  discoveredSecrets,
  feedback,
  showHint,
  touchInputRef,
  activityPanel,
  navigationPanel,
  onDismissHint,
  onToggleHint,
  onInspect,
  onTalk,
  onOpenRack,
  onOpenMap,
  mapButtonRef,
  onStartTour,
  onOpenChallenges,
  onStartShoot,
  onReleaseShoot,
  onCancelShoot,
  onInstantSwish,
  onRecallBall,
  onCycleCamera,
  onSwitchClassic,
}) {
  const { sound: soundEnabled } = useFx();
  const ballMeta = heldProject ? getBallTierMeta(heldProject) : null;
  const inSweetSpot = chargePower >= 0.42 && chargePower <= 0.88;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 pt-20 sm:p-6 sm:pt-20">
      {/* Top row: Scorebug & View Controls */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="pointer-events-auto glass flex flex-wrap items-center gap-3 border border-white/15 bg-ink-950/80 px-4 py-2 text-xs backdrop-blur-md">
          <div>
            <span className="text-ink-400">BUCKETS</span>
            <p className="font-display text-base font-bold text-amber-400">{shotsMade}</p>
          </div>
          <div className="h-6 w-px bg-white/15" />
          <div>
            <span className="text-ink-400">SECRETS</span>
            <p className="font-display text-base font-bold text-sea">
              {discoveredSecrets.length}/{SECRET_IDS.length}
            </p>
          </div>
          {ballMeta && (
            <>
              <div className="h-6 w-px bg-white/15" />
              <div className="flex items-center gap-2">
                <span className="size-3 rounded-full" style={{ background: ballMeta.color }} />
                <div>
                  <span className="text-[10px] tracking-wide text-amber-300 uppercase">
                    ${ballMeta.price} · {ballMeta.label}
                  </span>
                  <p className="font-semibold text-white">{heldProject.title}</p>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button ref={mapButtonRef} type="button" onClick={onOpenMap} className="btn btn-ghost btn-sm border border-white/15 bg-ink-950/80 backdrop-blur-md" title="Open arena map (M)">
            <FiMap /> Map
          </button>
          <button type="button" onClick={onStartTour} className="btn btn-ghost btn-sm border border-white/15 bg-ink-950/80 backdrop-blur-md">
            <FiCompass /> Tour
          </button>
          <button type="button" onClick={onOpenChallenges} className="btn btn-ghost btn-sm border border-white/15 bg-ink-950/80 backdrop-blur-md">
            <FiTarget /> Challenges
          </button>
          <button
            type="button"
            onClick={onOpenRack}
            className="btn btn-ghost btn-sm border border-white/15 bg-ink-950/80 backdrop-blur-md"
          >
            <FiLayers /> Ball Rack
          </button>
          <button type="button" onClick={onCycleCamera} className="icon-btn border border-white/15 bg-ink-950/80 backdrop-blur-md" title="Cycle camera preset (V)" aria-label="Cycle camera preset">
            <FiCamera />
          </button>
          <button
            type="button"
            onClick={() => fx.set({ sound: !soundEnabled })}
            className="icon-btn border border-white/15 bg-ink-950/80 backdrop-blur-md"
            title={soundEnabled ? 'Mute sound FX' : 'Enable sound FX'}
            aria-label={soundEnabled ? 'Mute sound FX' : 'Enable sound FX'}
          >
            {soundEnabled ? <FiVolume2 className="size-4 text-accent" /> : <FiVolumeX className="size-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleHint}
            className="icon-btn border border-white/15 bg-ink-950/80 backdrop-blur-md"
            title="Show controls"
            aria-label="Show controls"
          >
            <FiHelpCircle className="size-4" />
          </button>
          <button
            type="button"
            onClick={onSwitchClassic}
            className="btn btn-primary btn-sm shadow-lg"
            title="Switch to classic 2D portfolio layout"
          >
            <FiGrid /> Classic View
          </button>
        </div>
      </div>

      {/* Transient controls hint banner */}
      {showHint && (
        <div className="pointer-events-auto mx-auto max-w-md rounded-2xl border border-amber-400/35 bg-ink-950/88 p-4 text-center shadow-2xl backdrop-blur-md">
          <p className="font-display text-base font-bold text-amber-300">Welcome to Aman&apos;s Court</p>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-200">
            Walk with <kbd className="kbd">W</kbd> <kbd className="kbd">A</kbd> <kbd className="kbd">S</kbd>{' '}
            <kbd className="kbd">D</kbd> (hold <kbd className="kbd">Shift</kbd> to run, <kbd className="kbd">F</kbd> to sprint,{' '}
            <kbd className="kbd">CapsLock</kbd> to toggle pace). <strong>Drag on the court</strong> (or{' '}
            <kbd className="kbd">Q</kbd>/<kbd className="kbd">C</kbd>, scroll to zoom, <kbd className="kbd">V</kbd> to reset) to look around, straight up, or down. Press{' '}
            <kbd className="kbd">E</kbd> near people and desks, <kbd className="kbd">M</kbd> for the map, and hold <kbd className="kbd">Space</kbd> to shoot.
          </p>
          <button type="button" onClick={onDismissHint} className="btn btn-ghost btn-sm mt-3">
            Got it
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-col items-center gap-2 self-center overflow-y-auto">
        {navigationPanel}
        {activityPanel}
        {feedback && <p role="status" className="rounded-full border border-white/20 bg-ink-950/85 px-4 py-1.5 text-center text-xs font-semibold text-amber-300 shadow-lg backdrop-blur-md">{feedback}</p>}
      </div>

      {/* Bottom area: Power bar, Proximity prompts & Mobile touch controls */}
      <div className="flex items-end justify-between gap-4">
        <VirtualJoystick touchInputRef={touchInputRef} />

        <div className="mx-auto flex flex-col items-center gap-2.5">
          {/* Shot power meter */}
          {(isCharging || heldProject) && (
            <div className="pointer-events-auto glass flex flex-col items-center gap-1.5 border border-white/15 bg-ink-950/85 px-4 py-2.5 backdrop-blur-md">
              {isCharging ? (
                <>
                  <div className="relative h-3 w-52 overflow-hidden rounded-full bg-ink-800">
                    {/* Green swish target window: 42%..88% */}
                    <div
                      className="absolute inset-y-0 bg-emerald-500/35"
                      style={{ left: '42%', width: '46%' }}
                    />
                    <div
                      className={`h-full transition-none ${inSweetSpot ? 'bg-emerald-400' : 'bg-amber-400'}`}
                      style={{ width: `${Math.round(chargePower * 100)}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-ink-200">
                    {inSweetSpot ? 'GREEN ZONE — Release to Swish!' : 'Hold Space & release in green zone'}
                  </span>
                </>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                  <span className="text-ink-200">
                    {shotPending ? 'Shot in progress' : <>Hold <kbd className="kbd">Space</kbd> to shoot <strong>{heldProject.title}</strong></>}
                  </span>
                  {!challengeActive && <button
                    type="button"
                    onClick={onInstantSwish}
                    disabled={shotPending || looseBall}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition hover:bg-amber-300"
                    title="Auto-aim & sink shot"
                  >
                    <FiZap className="size-3" /> Quick Shoot
                  </button>}
                  {looseBall && (
                    <button
                      type="button"
                      onClick={onRecallBall}
                      className="inline-flex items-center gap-1 rounded-full border border-white/20 px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      <FiRefreshCw className="size-3" /> Recall (R)
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Contextual proximity action button */}
          {(nearbyStaff || nearbyHotspot || nearRack) && (
            <div className="pointer-events-auto flex flex-wrap justify-center gap-2">
              {nearbyStaff ? (
                <button type="button" onClick={() => onTalk(nearbyStaff)} className="btn btn-primary btn-sm shadow-xl">
                  [E] Talk to {nearbyStaff.role}
                </button>
              ) : nearbyHotspot ? (
                <button type="button" onClick={() => onInspect(nearbyHotspot)} className="btn btn-primary btn-sm shadow-xl">
                  [E] Inspect {nearbyHotspot.title}
                </button>
              ) : (
                <button type="button" onClick={onOpenRack} className="btn btn-primary btn-sm shadow-xl">
                  [E] Open Project Ball Rack
                </button>
              )}
            </div>
          )}
        </div>

        {/* Mobile shoot button */}
        <div className={`pointer-events-auto ${challengeActive ? '' : 'md:hidden'}`}>
          {heldProject && (
            <button
              type="button"
              onPointerDown={(event) => {
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                onStartShoot();
              }}
              onPointerUp={() => onReleaseShoot()}
              onPointerCancel={onCancelShoot}
              onKeyDown={(event) => {
                if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
                  event.preventDefault();
                  event.stopPropagation();
                  onStartShoot();
                }
              }}
              onKeyUp={(event) => {
                if (event.key === ' ' || event.key === 'Enter') {
                  event.preventDefault();
                  event.stopPropagation();
                  onReleaseShoot();
                }
              }}
              className="grid size-20 touch-none place-items-center rounded-full border-2 border-amber-300 bg-amber-400 font-display text-xs font-extrabold text-slate-950 shadow-xl active:scale-95"
            >
              HOLD TO
              <br />
              SHOOT
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
