// A little burst of sunset-coloured sparks wherever you click (Part 22).
// It's a <canvas> over the whole page that ignores the mouse
// (pointer-events: none), so clicks still reach the page underneath.
import { useEffect, useRef } from 'react';
import { hasFinePointer, useFx } from './fxStore.js';

const COLORS = ['--color-accent-soft', '--color-accent', '--color-coral', '--color-sea'];

export default function ClickSparks() {
  const { crazy } = useFx();
  const canvasRef = useRef(null);
  const enabled = crazy && hasFinePointer();

  useEffect(() => {
    if (!enabled) return undefined;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    const sparks = [];
    let frame = 0;

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * ratio;
      canvas.height = window.innerHeight * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const draw = () => {
      context.clearRect(0, 0, canvas.width, canvas.height);
      const now = performance.now();
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const spark = sparks[i];
        const life = (now - spark.born) / 450; // 0 when born, 1 when gone
        if (life >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        // Each spark is a short line flying outward and shrinking as it fades.
        const eased = 1 - (1 - life) ** 3;
        const distance = spark.speed * eased;
        const length = 12 * (1 - life);
        const x = spark.x + Math.cos(spark.angle) * distance;
        const y = spark.y + Math.sin(spark.angle) * distance;
        context.strokeStyle = spark.color;
        context.globalAlpha = 1 - life;
        context.lineWidth = 2.5;
        context.lineCap = 'round';
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + Math.cos(spark.angle) * length, y + Math.sin(spark.angle) * length);
        context.stroke();
      }
      context.globalAlpha = 1;
      frame = sparks.length ? requestAnimationFrame(draw) : 0;
    };

    const onDown = (event) => {
      if (event.target instanceof Element && event.target.closest('input, textarea, select, canvas')) return;
      const styles = getComputedStyle(document.documentElement);
      const born = performance.now();
      for (let i = 0; i < 10; i += 1) {
        sparks.push({
          x: event.clientX,
          y: event.clientY,
          angle: (Math.PI * 2 * i) / 10 + Math.random() * 0.3,
          speed: 38 + Math.random() * 26, // how far it flies, in pixels
          color: styles.getPropertyValue(COLORS[i % COLORS.length]).trim(),
          born,
        });
      }
      if (!frame) frame = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointerdown', onDown, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [enabled]);

  if (!enabled) return null;
  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[10002] size-full" />;
}
