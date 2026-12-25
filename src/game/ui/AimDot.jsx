// The dot in the middle of the screen, while the mouse turns the view.
//   small and white   nothing to grab
//   a ring round it   the ball is close enough: put the dot on it
//   green             on the ball: a left click takes it
//   orange            on the ball, but a grab would be a foul: their body is in the
//                     way, or they are going up with it
// A red bracket on one side: somebody grabs at your ball on that side. Change hands!
//
// Like the shot meter it reads the game before every picture and writes straight
// to the page, without rendering React again.
import { useEffect, useRef } from 'react';
import { sideInView } from '../play/defence.js';

export default function AimDot({ court }) {
  const dot = useRef(null);

  useEffect(() => {
    let frame;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      if (!dot.current) return; // gone a moment before this loop stops
      const { dataset, style } = dot.current;
      const { sight, me, paused } = court;
      const shown = Boolean(sight) && !paused;
      style.opacity = shown ? '1' : '0';
      if (!shown) return;
      const near = court.canReach() && me.action === 'free';
      const state = !near ? '' : court.isOnBall ? 'ball' : court.aim === 'ball' ? 'body' : 'near';
      if (dataset.state !== state) dataset.state = state;
      const threat = court.threat ? sideInView(sight, me.position, court.ball.position) : '';
      if (dataset.threat !== threat) dataset.threat = threat;
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, [court]);

  const bracket = 'absolute top-1/2 h-12 w-3 -translate-y-1/2 border-4 border-red-500 opacity-0';
  return (
    <div ref={dot} className="group absolute top-1/2 left-1/2 opacity-0" aria-hidden="true" data-testid="aim-dot">
      <span className="absolute size-2 -translate-1/2 rounded-full bg-white shadow-[0_0_0_1.5px_rgb(0_0_0/.55)] transition-transform group-data-[state=ball]:scale-150 group-data-[state=ball]:bg-green-window group-data-[state=body]:bg-hoop" />
      <span className="absolute size-7 -translate-1/2 rounded-full border-2 border-white/70 opacity-0 transition-[opacity,scale] group-data-[state=ball]:scale-125 group-data-[state=ball]:border-green-window group-data-[state=ball]:opacity-100 group-data-[state=body]:border-hoop group-data-[state=body]:opacity-100 group-data-[state=near]:opacity-100" />
      <span className={`${bracket} left-9 border-l-0 group-data-[threat=right]:opacity-100`} />
      <span className={`${bracket} right-9 border-r-0 group-data-[threat=left]:opacity-100`} />
    </div>
  );
}
