// Your best result in a mode, or how many games against others you won and lost.
import { getCharacter } from '../characters/roster.js';

export default function Record({ mode, record }) {
  if (!record) return <span className="text-ink-400">{mode.versus ? 'Not played yet' : 'No record yet'}</span>;
  if (mode.versus) return <span>Won <b className="text-gold">{record.score}</b>, lost <b className="text-gold">{record.losses ?? 0}</b></span>;
  return (
    <span>
      <b className="text-gold">{record.score}{mode.unit === 's' ? 's' : ''}</b> <span className="text-ink-400">· {getCharacter(record.characterId).name}</span>
    </span>
  );
}
