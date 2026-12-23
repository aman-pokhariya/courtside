import { useState } from 'react';
import { sfx } from '../audio/sfx.js';
import SettingsPanel from './SettingsPanel.jsx';

export default function PauseMenu({ mode, character, onResume, onRestart, onChangeLegend, onChangeVenue, onChangeMode, onQuit }) {
  const [tab, setTab] = useState('menu');
  const click = (fn) => () => { sfx.uiSelect(); fn(); };
  return (
    <div className="absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Paused">
      <div className="w-full max-w-md rounded-3xl glass p-6 animate-pop">
        <p className="text-xs font-bold tracking-[0.3em] text-ink-400">{mode.icon} {mode.name.toUpperCase()} · {character.name.toUpperCase()}</p>
        <h2 className="mt-1 font-display text-5xl tracking-wide">PAUSED</h2>
        {tab === 'menu' ? (
          <div className="mt-6 flex flex-col gap-2.5">
            <button type="button" autoFocus onClick={click(onResume)} className="menu-btn menu-btn-primary">Resume</button>
            <button type="button" onClick={click(onRestart)} className="menu-btn">Restart</button>
            <button type="button" onClick={click(() => setTab('settings'))} className="menu-btn">Settings</button>
            <button type="button" onClick={click(() => setTab('controls'))} className="menu-btn">Controls</button>
            <div className="grid grid-cols-3 gap-2.5">
              <button type="button" onClick={click(onChangeLegend)} className="menu-btn !px-2">Legend</button>
              <button type="button" onClick={click(onChangeVenue)} className="menu-btn !px-2">Venue</button>
              <button type="button" onClick={click(onChangeMode)} className="menu-btn !px-2">Mode</button>
            </div>
            <button type="button" onClick={click(onQuit)} className="menu-btn text-red-300">Quit to title</button>
          </div>
        ) : (
          <div className="mt-6">
            {tab === 'settings' ? <SettingsPanel /> : <ControlsList />}
            <button type="button" onClick={click(() => setTab('menu'))} className="menu-btn mt-4 w-full">Back</button>
          </div>
        )}
      </div>
    </div>
  );
}

export function ControlsList() {
  const rows = [
    ['W A S D / arrows', 'Move (relative to the camera)'],
    ['Shift', 'Sprint'],
    ['CapsLock', 'Walk / run toggle'],
    ['Space (hold, release)', 'Shoot: let go when the needle is in the green'],
    ['Space near the rim', 'Dunk (players with a dunk rating of 55+)'],
    ['Q / E or drag', 'Rotate the camera · mouse wheel zooms'],
    ['V', 'Switch camera (follow, broadcast, close, sky)'],
    ['R', 'Recall a loose ball'],
    ['Esc / P', 'Pause'],
  ];
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {rows.map(([key, text]) => (
        <li key={key} className="flex items-start justify-between gap-4 rounded-xl bg-white/5 px-3 py-2">
          <span className="font-mono text-xs font-bold text-gold">{key}</span>
          <span className="text-right text-ink-300">{text}</span>
        </li>
      ))}
    </ul>
  );
}
