// One scroll listener and one animation frame for every scroll effect (Part 23).
//
// Each effect (the sunset, the statement, the gallery, the navbar...) needs to
// MEASURE something (where an element is, how far the page has scrolled) and
// then WRITE something (a CSS variable, a style). If each effect did both in
// turn, every measurement after a write would make the browser lay the whole
// page out again, several times per frame. That's called "layout thrashing",
// and it makes scrolling stutter.
//
// So on each frame, all the effects measure first, and only then all of them write.
const effects = new Set();
let frame = 0;

function runFrame() {
  frame = 0;
  const measured = [...effects].map((effect) => [effect, effect.measure()]);
  for (const [effect, value] of measured) effect.apply(value);
}

function requestFrame() {
  if (!frame) frame = requestAnimationFrame(runFrame);
}

// measure() only reads the page and returns a value; apply(value) only writes.
// They run once now and then on every frame the page scrolls or resizes.
// Returns a function that stops them.
export function onScrollFrame(measure, apply) {
  const effect = { measure, apply };
  effects.add(effect);
  if (effects.size === 1) {
    window.addEventListener('scroll', requestFrame, { passive: true });
    window.addEventListener('resize', requestFrame);
  }
  requestFrame();
  return () => {
    effects.delete(effect);
    if (effects.size === 0) {
      window.removeEventListener('scroll', requestFrame);
      window.removeEventListener('resize', requestFrame);
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
}
