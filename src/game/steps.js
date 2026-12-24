// Long work cut into short steps, so the picture doesn't freeze meanwhile. The
// work is a generator: a function* that stops at every `yield` and goes on when
// it is asked for its next step.

// Does all of it now.
export function finish(steps) {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

const nextPicture = () => new Promise((resolve) => requestAnimationFrame(resolve));

// Does a few steps before every picture. budget(): for how many ms each time.
export async function inPieces(steps, budget) {
  for (;;) {
    await nextPicture();
    const end = performance.now() + budget();
    do {
      const step = steps.next();
      if (step.done) return step.value;
    } while (performance.now() < end);
  }
}
