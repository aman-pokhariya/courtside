import { useState } from 'react';
import { sfx } from '../audio/sfx.js';
import ControlsList from './ControlsList.jsx';
import SettingsPanel from './SettingsPanel.jsx';

// onFinish: only in games that go on until you end them
export default function PauseMenu({ mode, character, onResume, onFinish, onRestart, onChangeLegend, onChangeVenue, onChangeMode, onQuit }) {
  const [tab, setTab] = useState('menu');
  const click = (fn) => () => { sfx.uiSelect(); fn(); };
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Paused">
      <div className="w-full max-w-md rounded-3xl glass p-6 animate-pop">
        <p className="text-xs font-bold tracking-[0.3em] text-ink-400">{mode.icon} {mode.name.toUpperCase()} · {character.name.toUpperCase()}</p>
        <h2 className="mt-1 font-display text-5xl tracking-wide">PAUSED</h2>
        {tab === 'menu' ? (
          <div className="mt-6 flex flex-col gap-2.5">
            <button type="button" autoFocus onClick={click(onResume)} className="menu-btn menu-btn-primary">Resume</button>
            {onFinish && <button type="button" onClick={click(onFinish)} className="menu-btn">Finish and see your numbers</button>}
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
