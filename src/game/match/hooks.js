// What every game needs: messages, the countdown, pausing and the crowd.
import { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from '../audio/sfx.js';
import { gameEvents } from '../state/events.js';
import { useCoarsePointer } from '../ui/TouchControls.jsx';

const COUNTDOWN_FROM = 3;

// Short messages at the bottom of the screen.
export function useMessages() {
  const [message, setMessage] = useState({ text: '', id: 0 });
  const timer = useRef(null);
  const say = useCallback((text) => {
    setMessage((current) => ({ text, id: current.id + 1 }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage((current) => ({ ...current, text: '' })), 2400);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [message, say];
}

// Crowd and music for as long as the game is open.
export function useGameSound() {
  useEffect(() => {
    sfx.startCrowd();
    sfx.startMusic('game');
    sfx.setHype(0.35);
    return () => {
      sfx.stopCrowd();
      sfx.startMusic('menu');
    };
  }, []);
}

// 3-2-1-GO. It waits until the court is ready, so the clock never runs while
// the browser is still loading. Returns the number, or null once it's over.
export function useCountdown({ skip = false, paused, ready, onGo }) {
  const [count, setCount] = useState(skip ? null : COUNTDOWN_FROM);
  const announced = useRef(null);
  const go = useRef(onGo);
  go.current = onGo;
  useEffect(() => {
    if (count === null || paused || !ready) return undefined;
    if (announced.current !== count) {
      announced.current = count;
      gameEvents.emit('game:countdown', { value: count });
    }
    const timer = setTimeout(() => {
      setCount(count === 0 ? null : count - 1);
      if (count === 0) go.current();
    }, count === 0 ? 650 : 800);
    return () => clearTimeout(timer);
  }, [count, paused, ready]);
  return count;
}

// Esc / P, a hidden tab and a window without focus pause the game. (The clock
// counts real time: a Blitz used to run on unseen while you looked at another tab.)
// While the game has the mouse, the browser keeps Esc for itself and only gives
// the mouse back. That counts as Esc too.
const SAME_KEY = 350; // ms: some browsers tell about both
export function usePause(over, controls) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (over) return undefined;
    const pause = () => setPaused(true);
    let escaped = -Infinity;
    controls.onEscape = () => {
      escaped = performance.now();
      pause();
    };
    const handlers = [
      [window, 'keydown', (event) => {
        if (event.code !== 'Escape' && event.code !== 'KeyP') return;
        event.preventDefault();
        if (event.code === 'KeyP' || performance.now() - escaped > SAME_KEY) setPaused((p) => !p);
      }],
      [document, 'visibilitychange', () => { if (document.hidden) pause(); }],
      [window, 'blur', pause],
    ];
    for (const [target, type, handler] of handlers) target.addEventListener(type, handler);
    return () => {
      controls.onEscape = null;
      for (const [target, type, handler] of handlers) target.removeEventListener(type, handler);
    };
  }, [over, controls]);
  return [paused, setPaused];
}

// The game has the mouse while there is no menu. Browsers only give it after a
// click or a key: the one on Start or Resume. (Without one, a click on the
// picture does it, see play/Controls.js.) Not on phones, where nobody has one.
export function useMouse(controls, menuIsOpen) {
  const coarse = useCoarsePointer();
  useEffect(() => {
    if (menuIsOpen || coarse) controls.freeMouse();
    else controls.catchMouse();
  }, [controls, menuIsOpen, coarse]);
  useEffect(() => () => controls.freeMouse(), [controls]);
}

// A clock that counts real seconds while `running`. A longer gap between two
// ticks means the browser froze (a background tab), and that doesn't count.
const MAX_STEP = 0.25;
export function useClock(running, onTick) {
  const tick = useRef(onTick);
  tick.current = onTick;
  useEffect(() => {
    if (!running) return undefined;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      tick.current(Math.min(MAX_STEP, (now - last) / 1000));
      last = now;
    }, 100);
    return () => clearInterval(timer);
  }, [running]);
}
