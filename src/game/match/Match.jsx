// One game from the countdown to the results. A new game mounts a fresh one.
import { getMode } from '../modes/modes.js';
import { useGameStore } from '../state/store.js';
import SoloMatch from './SoloMatch.jsx';
import VersusMatch from './VersusMatch.jsx';

export default function Match(props) {
  const mode = getMode(useGameStore((s) => s.modeId));
  const Kind = mode.versus ? VersusMatch : SoloMatch;
  return <Kind mode={mode} {...props} />;
}
