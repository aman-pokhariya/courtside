// Graphics quality, sound, camera and mouse. Saved in localStorage.
import { useEffect } from 'react';
import { sfx } from '../audio/sfx.js';
import { QUALITY_LEVELS } from '../graphics/quality.js';
import { store, useGameStore } from '../state/store.js';
import { useCoarsePointer } from './TouchControls.jsx';

const Slider = ({ label, ...input }) => (
  <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold">
    <span className="shrink-0">{label}</span>
    <input type="range" className="w-full accent-orange-500" {...input} />
  </label>
);

function Toggle({ label, value, onChange }) {
  return (
    <button
      type="button"
      onClick={() => { sfx.uiSelect(); onChange(!value); }}
      className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-left text-sm font-semibold hover:bg-white/10"
      aria-pressed={value}
    >
      <span>{label}</span>
      <span className={`relative h-6 w-11 rounded-full transition ${value ? 'bg-green-window' : 'bg-white/20'}`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${value ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

export default function SettingsPanel() {
  const settings = useGameStore((s) => s.settings);
  const set = (patch) => store.updateSettings(patch);
  const hasKeyboard = !useCoarsePointer();
  useEffect(() => store.findQuality(), []);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs font-bold tracking-[0.2em] text-ink-400">GRAPHICS QUALITY</p>
      <div className="grid grid-cols-4 gap-2">
        {QUALITY_LEVELS.map((q) => (
          <button
            key={q.id}
            type="button"
            onClick={() => { sfx.uiSelect(); set({ quality: q.id }); }}
            className={`rounded-xl border px-1 py-2.5 text-center text-xs font-bold transition ${settings.quality === q.id ? 'border-hoop bg-hoop/20 text-white' : 'border-white/10 bg-white/5 text-ink-300 hover:bg-white/10'}`}
            title={q.hint}
          >
            {q.label}
            <span className="block text-[10px] font-medium text-ink-400">{q.hint}</span>
          </button>
        ))}
      </div>
      <Toggle label="Sound effects & crowd" value={settings.sound} onChange={(sound) => set({ sound })} />
      <Toggle label="Music" value={settings.music} onChange={(music) => set({ music })} />
      <Toggle label="Camera shake" value={settings.cameraShake} onChange={(cameraShake) => set({ cameraShake })} />
      <Toggle label="Change hands by itself when they grab" value={settings.autoHand} onChange={(autoHand) => set({ autoHand })} />
      {hasKeyboard && <Toggle label="Show keyboard help in game" value={settings.showControls} onChange={(showControls) => set({ showControls })} />}
      <Slider label="Volume" min="0" max="1" step="0.05" value={settings.volume} onChange={(e) => set({ volume: Number(e.target.value) })} />
      {hasKeyboard && <Slider label="Mouse speed" min="0.3" max="2.5" step="0.1" value={settings.mouseSpeed} onChange={(e) => set({ mouseSpeed: Number(e.target.value) })} />}
    </div>
  );
}
