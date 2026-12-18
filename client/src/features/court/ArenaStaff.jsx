import { Html } from '@react-three/drei';
import { useEffect, useId, useRef } from 'react';
import { FiArrowRight, FiMapPin, FiMessageCircle, FiX } from 'react-icons/fi';

export function StaffMarker({ staff, interactive, onTalk }) {
  const [x, , z] = staff.position;
  const label = (
    <>
      <FiMessageCircle className="size-3.5 shrink-0" style={{ color: staff.accent }} />
      {interactive ? <>Talk to {staff.name} <kbd className="kbd ml-1">E</kbd></> : staff.role}
    </>
  );
  const className = 'flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/20 bg-[#101720]/95 px-3 py-1.5 text-xs font-semibold text-white shadow-lg';

  return (
    <Html position={[x, staff.height + 0.35, z]} center distanceFactor={11} style={{ pointerEvents: 'none' }}>
      {interactive ? (
        <button type="button" onClick={() => onTalk(staff)} className={`${className} pointer-events-auto hover:border-amber-300`}>
          {label}
        </button>
      ) : (
        <span className={`${className} pointer-events-none opacity-85`}>{label}</span>
      )}
    </Html>
  );
}

export function StaffModal({ staff, onClose, onSetWaypoint, onOpenDestination }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [staff]);

  if (!staff) return null;

  const chooseDestination = (action) => {
    onClose();
    action(staff.destinationId);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-2xl border border-white/15 bg-[#101720] p-0 text-white shadow-2xl backdrop:bg-black/65 backdrop:backdrop-blur-sm"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start gap-3.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5" style={{ color: staff.accent }}>
            <FiMessageCircle className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 grow">
            <p className="text-xs font-semibold" style={{ color: staff.accent }}>{staff.role}</p>
            <h2 id={titleId} className="font-display text-xl font-bold">{staff.name}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close conversation" className="icon-btn shrink-0">
            <FiX className="size-5" />
          </button>
        </div>
        <p id={descriptionId} className="my-5 text-sm leading-relaxed text-slate-200">{staff.dialogue}</p>
        <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => chooseDestination(onSetWaypoint)}>
            <FiMapPin aria-hidden="true" /> Set waypoint
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => chooseDestination(onOpenDestination)}>
            Open {staff.destinationLabel.toLowerCase()} <FiArrowRight aria-hidden="true" />
          </button>
        </div>
      </div>
    </dialog>
  );
}
