// What every game needs: messages, the countdown, pausing and the crowd.
import { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from '../audio/sfx.js';
import { gameEvents } from '../state/events.js';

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
export function usePause(over) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (over) return undefined;
    const pause = () => setPaused(true);
    const handlers = [
      [window, 'keydown', (event) => {
        if (event.code !== 'Escape' && event.code !== 'KeyP') return;
        event.preventDefault();
        setPaused((p) => !p);
      }],
      [document, 'visibilitychange', () => { if (document.hidden) pause(); }],
      [window, 'blur', pause],
    ];
    for (const [target, type, handler] of handlers) target.addEventListener(type, handler);
    return () => { for (const [target, type, handler] of handlers) target.removeEventListener(type, handler); };
  }, [over]);
  return [paused, setPaused];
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
