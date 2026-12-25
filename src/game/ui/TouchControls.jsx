// The joystick and buttons for phones and tablets.
import { useEffect, useRef, useState } from 'react';

// True on phones and tablets, where a finger is the main pointer. Those get the
// on-screen joystick and SHOOT button at every screen size. The controls used
// to depend on width alone, so a phone held sideways (wider than 768 px) got
// keyboard help and no way to move or shoot.
const COARSE_QUERY = '(pointer: coarse)';
export const isCoarsePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.(COARSE_QUERY).matches;
export function useCoarsePointer() {
  const [coarse, setCoarse] = useState(isCoarsePointer);
  useEffect(() => {
    const mq = window.matchMedia?.(COARSE_QUERY);
    if (!mq) return undefined;
    const onChange = () => setCoarse(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return coarse;
}

// joystick: { x, y, far }, x and y -1..1, read by play/Controls.js every frame.
function VirtualJoystick({ joystick }) {
  const padRef = useRef(null);
  const knobRef = useRef(null);
  const update = (clientX, clientY) => {
    const rect = padRef.current.getBoundingClientRect();
    const max = rect.width / 2 - 14;
    let dx = clientX - (rect.left + rect.width / 2);
    let dy = clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist > max) {
      dx = (dx / dist) * max;
      dy = (dy / dist) * max;
    }
    joystick.x = dx / max;
    joystick.y = dy / max;
    joystick.far = dist > rect.width * 0.62; // the finger slid off the pad: sprint
    knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const reset = () => {
    Object.assign(joystick, { x: 0, y: 0, far: false });
    if (knobRef.current) knobRef.current.style.transform = 'translate(0, 0)';
  };
  // Gone with a finger still on it (restart): your player would run on alone.
  useEffect(() => () => { Object.assign(joystick, { x: 0, y: 0, far: false }); }, [joystick]);
  return (
    <div
      ref={padRef}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); update(e.clientX, e.clientY); }}
      onPointerMove={(e) => { if (e.buttons > 0 || e.pointerType === 'touch') update(e.clientX, e.clientY); }}
      onPointerUp={reset}
      onPointerCancel={reset}
      className="pointer-events-auto grid size-28 touch-none place-items-center rounded-full border border-white/25 bg-black/40 backdrop-blur-md"
      data-hud="joystick"
      aria-label="Move joystick"
    >
      <div ref={knobRef} className="size-12 rounded-full bg-hoop/90 shadow-lg" />
    </div>
  );
}

const SmallButton = ({ onPress, children, label, ref }) => (
  <button
    ref={ref}
    type="button"
    tabIndex={-1}
    aria-label={label}
    onPointerDown={(e) => { e.preventDefault(); onPress(); }}
    className="grid size-14 touch-none place-items-center rounded-full border border-white/30 bg-black/55 text-[11px] font-black tracking-wide active:scale-95 data-[now=true]:border-red-400 data-[now=true]:bg-red-600"
  >
    {children}
  </button>
);

// Changes hands. It turns red while somebody grabs at the hand with the ball.
function HandButton({ controls }) {
  const button = useRef(null);
  useEffect(() => {
    let frame;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const now = String(Boolean(controls.court.threat));
      // The button is gone a moment before this loop stops.
      if (button.current && button.current.dataset.now !== now) button.current.dataset.now = now;
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, [controls]);
  return <SmallButton ref={button} onPress={() => controls.changeHand()} label="Change hands">HAND</SmallButton>;
}

// defending: the buttons are for jumping and stealing. recall: there is a button
// that brings the ball back. teams: ... or one to pass, and in defence to play
// another teammate.
//
// Two rows and not three: the shot meter is right above them on a phone.
export default function TouchControls({ coarse, controls, defending = false, recall = true, teams = false }) {
  const { court, joystick } = controls;
  const back = !defending && <SmallButton onPress={() => court.stepBack()} label="Step back">BACK</SmallButton>;
  const other = recall ? <SmallButton onPress={() => court.recallBall()} label="Get the ball back">BALL</SmallButton>
    : teams && !defending ? <SmallButton onPress={() => controls.pass()} label="Pass">PASS</SmallButton> : null;
  return (
    <div className={`absolute right-4 bottom-6 left-4 flex items-end justify-between ${coarse ? '' : 'md:hidden'}`} data-hud="touch">
      <VirtualJoystick joystick={joystick} />
      <div className="pointer-events-auto grid grid-cols-[auto_auto] items-end justify-items-center gap-2.5" data-hud="touch-right">
        <div className="relative">
          {other ? <>{other}{back && <div className="absolute right-full bottom-0 mr-2.5">{back}</div>}</> : back}
        </div>
        {!defending ? <HandButton controls={controls} /> : teams ? <SmallButton onPress={() => controls.switchPlayer()} label="Play another teammate">SWAP</SmallButton> : <span />}
        <SmallButton onPress={() => controls.trick()} label={defending ? 'Grab at the ball' : 'Fake a shot'}>{defending ? 'STEAL' : 'FAKE'}</SmallButton>
        <button
          type="button"
          tabIndex={-1}
          // Capture the finger, so lifting it after sliding off the button
          // still releases the shot (the meter used to keep running).
          onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); controls.press(); }}
          onPointerUp={(e) => { e.preventDefault(); court.releaseShoot(); }}
          onPointerCancel={() => court.releaseShoot()}
          className="grid size-24 touch-none place-items-center rounded-full border-4 border-orange-200 bg-hoop font-display text-lg text-black shadow-[0_0_40px_-6px_#ff6b1a] active:scale-95"
        >
          {defending ? 'JUMP' : 'SHOOT'}
        </button>
      </div>
    </div>
  );
}
