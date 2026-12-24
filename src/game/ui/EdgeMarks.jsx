// 3 on 3: teammates who are outside the picture (often on a phone) get a small
// mark at the edge of the screen, so you know where a pass would go. The one
// who gets it has a coloured border: green = free, red = somebody is in the way.
//
// Like the shot meter it reads the game before every picture and writes straight
// to the page, without rendering React again.
import { useEffect, useRef } from 'react';
import { besidePicture } from '../play/FollowCamera.js';
import Badge from './Badge.jsx';

const GAP = 46;             // pixels between two marks on the same side
const [HIGH, LOW] = [0.3, 0.6]; // the part of the screen that has no buttons

const isRisky = ({ risk }) => risk > 0.3;

export default function EdgeMarks({ court, view, team }) {
  const marks = useRef(new Map()); // player -> element

  useEffect(() => {
    let frame;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const { me, aimed, ball } = court;
      const last = { '-1': -Infinity, 1: -Infinity };
      const attacking = ball.holder === me && view.camera;
      const places = team.map((player) => ({ player, place: attacking && player !== me ? besidePicture(view.camera, player.position) : null }));
      places.sort((a, b) => (a.place?.down ?? 0) - (b.place?.down ?? 0));
      for (const { player, place } of places) {
        const element = marks.current.get(player);
        if (!element) continue;
        element.style.opacity = place ? '1' : '0';
        if (!place) continue;
        const { side } = place;
        const y = Math.max(window.innerHeight * Math.min(LOW, Math.max(HIGH, place.down)), last[side] + GAP);
        last[side] = y;
        element.style.left = side < 0 ? '6px' : 'auto';
        element.style.right = side < 0 ? 'auto' : '6px';
        element.style.transform = `translateY(${y.toFixed(0)}px)`;
        element.dataset.side = side < 0 ? 'left' : 'right';
        element.dataset.pass = aimed?.to !== player ? '' : isRisky(aimed) ? 'risky' : 'free';
      }
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [court, view, team]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true">
      {team.map((player) => (
        <span
          key={player.id}
          ref={(element) => { marks.current.set(player, element); }}
          data-testid="edge-mark"
          className="group absolute top-0 flex items-center gap-1 rounded-xl border-2 border-white/25 bg-black/60 p-0.5 opacity-0 transition-opacity data-[pass=free]:border-green-window data-[pass=risky]:border-red-500 data-[side=left]:flex-row data-[side=right]:flex-row-reverse"
        >
          <span className="font-display text-xl leading-none text-white group-data-[side=right]:rotate-180">‹</span>
          <Badge character={player.character} className="size-7 rounded-lg text-sm" />
        </span>
      ))}
    </div>
  );
}
