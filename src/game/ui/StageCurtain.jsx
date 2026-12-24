// Covers the court while it loads: a photo of the venue, and what's going on.
// Behind the mode menu only the photo shows, so you can already choose.
import { publicUrl } from '../publicUrl.js';
import { getVenue } from '../venues/registry.js';

export default function StageCurtain({ venueId, open, failed, inMenu, onRetry, onChangeVenue }) {
  const venue = getVenue(venueId);
  const [dark, mid] = venue.colors;
  return (
    <div
      className={`absolute inset-0 grid place-items-center overflow-hidden bg-ink-950 transition-opacity duration-500 ${open ? 'pointer-events-none opacity-0' : ''}`}
      style={{ background: `linear-gradient(160deg, ${mid}, ${dark})` }}
      aria-hidden={open}
    >
      <img src={publicUrl(`venues/${venue.id}/thumb.jpg`)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-55" />
      <div className="absolute inset-0 bg-black/45" />
      {failed ? (
        <div className="relative z-30 flex max-w-sm flex-col items-center gap-4 rounded-3xl glass p-6 text-center" role="alert">
          <p className="font-display text-3xl tracking-wide">COULDN&apos;T LOAD THE COURT</p>
          <p className="text-sm text-ink-300">Check your internet connection and try again.</p>
          <div className="flex gap-3">
            <button type="button" className="menu-btn menu-btn-primary" onClick={onRetry}>Try again</button>
            <button type="button" className="menu-btn" onClick={onChangeVenue}>Other venue</button>
          </div>
        </div>
      ) : !open && (
        <div className={`relative flex flex-col items-center gap-4 ${inMenu ? 'max-lg:hidden' : ''}`} data-testid={inMenu ? 'court-loading' : 'venue-loading'}>
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/20 border-t-hoop" />
          <p className="font-display text-2xl tracking-[0.18em] [text-shadow:0_2px_12px_rgb(0_0_0/.9)]">LOADING {venue.name.toUpperCase()}…</p>
        </div>
      )}
    </div>
  );
}
