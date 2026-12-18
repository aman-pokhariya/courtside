// A tiny Earth with the Moon circling it, a nod to your first CSS project.
// Used as the loading spinner and on the 404 page.
export default function OrbitLoader({ size = 56, label, decorative = false }) {
  return (
    <div
      className="flex flex-col items-center gap-4"
      {...(decorative ? { 'aria-hidden': true } : { role: 'status', 'aria-live': 'polite' })}
    >
      <div className="relative" style={{ width: size, height: size }}>
        <span className="absolute inset-[28%] rounded-full bg-linear-to-br from-sea to-ink-600 shadow-[0_0_24px_rgb(63_184_175/0.5)]" />
        <span className="absolute inset-0 rounded-full border border-dashed border-white/15" />
        <span className="absolute inset-0 animate-orbit [animation-duration:1.8s]">
          <span className="absolute top-0 left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink-100 shadow-[0_0_10px_rgb(255_255_255/0.8)]" />
        </span>
      </div>
      {label && <p className="text-sm text-ink-300">{label}</p>}
      {!label && !decorative && <span className="sr-only">Loading</span>}
    </div>
  );
}
