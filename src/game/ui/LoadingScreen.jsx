export default function LoadingScreen({ label = 'Loading' }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-ink-950">
      <div className="flex flex-col items-center gap-5">
        <div className="h-16 w-16 animate-spin rounded-full border-4 border-hoop/25 border-t-hoop" />
        <p className="font-display text-xl tracking-[0.3em] text-ink-300 uppercase">{label}</p>
      </div>
    </div>
  );
}
