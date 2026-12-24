import { lazy, Suspense, useEffect } from 'react';
import { installAudioEventBridge } from './game/audio/eventBridge.js';
import { sfx } from './game/audio/sfx.js';
import { useGameStore } from './game/state/store.js';
import CharacterSelect from './game/ui/CharacterSelect.jsx';
import { loadStage } from './game/loading/ahead.js';
import LoadingScreen from './game/ui/LoadingScreen.jsx';
import ModeSelect from './game/ui/ModeSelect.jsx';
import TitleScreen from './game/ui/TitleScreen.jsx';
import VenueSelect from './game/ui/VenueSelect.jsx';

// Sounds react to game events (shots, dunks, buzzer...). Installed once.
installAudioEventBridge();

const GameStage = lazy(loadStage);

// One screen at a time: title -> select (legend) -> venue -> modes -> game.
// The 3D court opens with the mode menu, which lies on top of it.
export default function App() {
  const screen = useGameStore((s) => s.screen);
  const settings = useGameStore((s) => s.settings);

  // Browsers only allow sound after the first click or key press.
  useEffect(() => {
    const unlock = () => sfx.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    sfx.setEnabled(settings.sound);
    sfx.setMusicEnabled(settings.music);
    sfx.setVolume(settings.volume);
  }, [settings.sound, settings.music, settings.volume]);

  return (
    <main className="relative h-full w-full overflow-hidden">
      {screen === 'title' && <TitleScreen />}
      {screen === 'select' && <CharacterSelect />}
      {screen === 'venue' && <VenueSelect />}
      {(screen === 'modes' || screen === 'game') && (
        <Suspense fallback={<LoadingScreen label="Warming up" />}>
          <GameStage />
        </Suspense>
      )}
      {screen === 'modes' && <ModeSelect />}
    </main>
  );
}
