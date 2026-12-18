// The sunset mark from favicon.svg next to your first name.
export default function Logo({ name = 'Portfolio' }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" width="32" height="32" className="size-8" />
      {/* Part 22: a short glitch when you point at it (.glitch in index.css) */}
      <span className="glitch glitch-hover font-display text-lg font-bold tracking-tight text-ink-100" data-text={`${name}.`}>
        {name}
        <span className="text-accent">.</span>
      </span>
    </span>
  );
}
