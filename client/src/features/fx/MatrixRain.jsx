// "Digital rain" in sunset colours, started by the terminal's `matrix` command
// or the command palette (Part 25). It stops by itself after 8 seconds, or when
// you press a key or click.
//
// The screen is split into columns. Each column has a "head" that falls one
// character per frame. Instead of clearing the canvas, each frame paints a
// see-through dark layer over it, so older characters fade into trails.
import { useEffect, useRef } from 'react';
import { ui, useUi } from '../../lib/uiStore.js';

const GLYPHS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789AMANｱｶｻﾀﾅﾊﾏﾔﾗﾜ<>/{}';
const SIZE = 18;

export default function MatrixRain() {
  const running = useUi((state) => state.matrix);
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!running) return undefined;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const columns = Math.ceil(canvas.width / SIZE);
    const heads = Array.from({ length: columns }, () => Math.floor(Math.random() * -40));
    let frame = 0;
    let last = 0;

    const draw = (time) => {
      frame = requestAnimationFrame(draw);
      if (time - last < 45) return; // about 22 steps a second looks right
      last = time;
      context.fillStyle = 'rgba(5, 9, 13, 0.14)';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.font = `${SIZE}px "JetBrains Mono", monospace`;
      heads.forEach((row, column) => {
        const character = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        const x = column * SIZE;
        const y = row * SIZE;
        context.fillStyle = '#fff1d6'; // the bright head
        context.fillText(character, x, y);
        context.fillStyle = Math.random() > 0.5 ? '#f0a500' : '#ff7a59'; // the trail just behind it
        context.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], x, y - SIZE);
        heads[column] = y > canvas.height && Math.random() > 0.975 ? 0 : row + 1;
      });
    };
    frame = requestAnimationFrame(draw);

    const stop = () => ui.stopMatrix();
    const timer = setTimeout(stop, 8000);
    // Listen a moment later: the key press (or click) that started the rain is
    // still travelling up through the page, and would stop it straight away.
    const listen = setTimeout(() => {
      window.addEventListener('keydown', stop);
      window.addEventListener('pointerdown', stop);
    }, 300);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      clearTimeout(listen);
      window.removeEventListener('keydown', stop);
      window.removeEventListener('pointerdown', stop);
    };
  }, [running]);

  if (!running) return null;
  return (
    <div aria-hidden="true" className="fixed inset-0 z-[10005] animate-[fade-in_0.4s_ease] bg-[#05090d]">
      <canvas ref={canvasRef} className="size-full" />
      <p className="absolute bottom-6 left-1/2 -translate-x-1/2 font-mono text-xs text-[#8393a3]">Press any key to wake up, Neo</p>
    </div>
  );
}
