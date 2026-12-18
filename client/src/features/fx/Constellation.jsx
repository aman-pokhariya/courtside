// Drifting stars that join into constellations near each other and near your
// mouse (Part 25). It sits behind the Contact section on a <canvas>.
//
// Every frame: move each star a little, draw it, then draw a line between any
// two stars closer than 110px. The closer they are, the brighter the line.
// That's about 5,000 distance checks per frame, easy for any computer.
import { useEffect, useRef } from 'react';
import { useTheme } from '../../hooks/useTheme.js';
import { useFx } from './fxStore.js';

const LINK = 110;
const POINTER_LINK = 170;

export default function Constellation() {
  const canvasRef = useRef(null);
  const { crazy } = useFx();
  const theme = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    const area = canvas.parentElement;
    const context = canvas.getContext('2d');
    const rgb = theme === 'day' ? '180, 83, 9' : '255, 214, 160';
    const pointer = { x: -9999, y: -9999 };
    let stars = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let visible = false;

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      width = area.clientWidth;
      height = area.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(110, Math.round((width * height) / 12000));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
        r: 0.6 + Math.random() * 1.4,
      }));
    };

    const draw = () => {
      context.clearRect(0, 0, width, height);
      for (const star of stars) {
        if (crazy) {
          star.x = (star.x + star.vx + width) % width;
          star.y = (star.y + star.vy + height) % height;
        }
        context.fillStyle = `rgba(${rgb}, 0.8)`;
        context.beginPath();
        context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        context.fill();
      }
      for (let i = 0; i < stars.length; i += 1) {
        for (let j = i + 1; j < stars.length; j += 1) {
          const distance = Math.hypot(stars[i].x - stars[j].x, stars[i].y - stars[j].y);
          if (distance < LINK) {
            context.strokeStyle = `rgba(${rgb}, ${(1 - distance / LINK) * 0.25})`;
            context.beginPath();
            context.moveTo(stars[i].x, stars[i].y);
            context.lineTo(stars[j].x, stars[j].y);
            context.stroke();
          }
        }
        const toPointer = Math.hypot(stars[i].x - pointer.x, stars[i].y - pointer.y);
        if (toPointer < POINTER_LINK) {
          context.strokeStyle = `rgba(${rgb}, ${(1 - toPointer / POINTER_LINK) * 0.6})`;
          context.beginPath();
          context.moveTo(stars[i].x, stars[i].y);
          context.lineTo(pointer.x, pointer.y);
          context.stroke();
        }
      }
      frame = crazy && visible ? requestAnimationFrame(draw) : 0;
    };

    const start = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const onMove = (event) => {
      const box = area.getBoundingClientRect();
      pointer.x = event.clientX - box.left;
      pointer.y = event.clientY - box.top;
      if (!crazy) start(); // calm mode: redraw once, no drifting
    };
    const onLeave = () => {
      pointer.x = -9999;
      pointer.y = -9999;
    };

    const observer = new IntersectionObserver((entries) => {
      visible = entries.at(-1).isIntersecting; // the newest entry (a call can bring several)
      if (visible) start();
    });
    resize();
    start();
    observer.observe(area);
    window.addEventListener('resize', resize);
    area.addEventListener('pointermove', onMove);
    area.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', resize);
      area.removeEventListener('pointermove', onMove);
      area.removeEventListener('pointerleave', onLeave);
    };
  }, [crazy, theme]);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full" />;
}
