// The FX button and its panel (Part 21): every visitor chooses how wild the
// site should be. Crazy or Calm, smooth scrolling, the custom cursor, sound
// effects and the ambient sunset sound.
import { useEffect, useRef, useState } from 'react';
import { FiZap } from 'react-icons/fi';
import { fx, hasFinePointer, useFx } from './fxStore.js';
import { sound } from './sound.js';

function Switch({ label, hint, checked, disabled, onChange }) {
  return (
    <label className={`flex items-start justify-between gap-4 py-2.5 ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
      <span>
        <span className="block text-sm text-ink-100">{label}</span>
        {hint && <span className="block text-xs text-ink-400">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-ink-600 transition peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-[#fffaf2] after:shadow after:transition peer-checked:after:translate-x-4"
      />
    </label>
  );
}

// The settings themselves, also used inside the mobile menu and AmanOS.
// AmanOS isn't a scrolling page and keeps its normal cursor, so it hides those two.
// So do touch screens: touch scrolling stays native, and there's no cursor to replace.
export function FxSettings({ pageOptions = true }) {
  const settings = useFx();
  const showPointerOptions = pageOptions && hasFinePointer();
  const motionButton = (value, label) => (
    <button
      type="button"
      aria-pressed={settings.motion === value}
      disabled={settings.systemReduced}
      onClick={() => fx.set({ motion: value })}
      className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
        settings.motion === value && !settings.systemReduced ? 'bg-accent text-ink-950' : 'text-ink-300 hover:text-ink-100'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div>
      <p className="text-xs font-semibold tracking-wider text-ink-400 uppercase">Animations</p>
      <div className="mt-2 flex rounded-xl border border-white/10 bg-white/5 p-1">
        {motionButton('crazy', 'Crazy')}
        {motionButton('calm', 'Calm')}
      </div>
      {settings.systemReduced && <p className="mt-2 text-xs text-ink-400">Your device asks for reduced motion, so the site stays calm.</p>}

      <div className="mt-3 divide-y divide-white/10">
        {showPointerOptions && (
          <>
            <Switch label="Smooth scrolling" hint="Glide instead of jump" checked={settings.smooth} disabled={settings.calm} onChange={(smooth) => fx.set({ smooth })} />
            <Switch label="Custom cursor" hint="Mouse and trackpad only" checked={settings.cursor} disabled={settings.calm} onChange={(cursor) => fx.set({ cursor })} />
          </>
        )}
        <Switch
          label="Sound effects"
          hint="Clicks, chimes and whooshes"
          checked={settings.sound}
          onChange={(on) => {
            fx.set({ sound: on });
            if (on) sound.chime();
          }}
        />
        <Switch label="Sunset ambience" hint="Waves and wind chimes" checked={settings.ambient} disabled={!settings.sound} onChange={(ambient) => fx.set({ ambient })} />
      </div>
    </div>
  );
}

export default function FxPanel() {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const { crazy } = useFx();

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => !boxRef.current?.contains(event.target) && setOpen(false);
    const onKey = (event) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={boxRef} className="relative hidden sm:block">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label="Effects settings"
        title="Effects"
        data-magnetic="0.25"
        className={`icon-btn ${crazy ? 'text-accent' : ''}`}
      >
        <FiZap className="size-[18px]" />
      </button>
      {open && (
        <div className="glass absolute top-12 right-0 z-50 w-72 animate-fade-up bg-ink-900/95 p-4 shadow-2xl" role="dialog" aria-label="Effects settings">
          <FxSettings />
        </div>
      )}
    </div>
  );
}
