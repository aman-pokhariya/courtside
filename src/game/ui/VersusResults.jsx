// The end of a game against other legends.
import Badge from './Badge.jsx';
import { ResultButtons, Stat } from './ResultsScreen.jsx';

const some = (count, one) => `${count} ${one}${count === 1 ? '' : 's'}`;

// One against one: a big row for each player.
function Player({ side, isYou }) {
  const { character, result } = side;
  const { makes, attempts, steals, blocks } = side.lines?.[0] ?? side;
  const percent = attempts ? Math.round((makes / attempts) * 100) : 0;
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
      <Badge character={character} className="size-12 rounded-xl text-2xl" />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate font-bold">{character.name}{isYou ? ' (you)' : ''}</span>
        <span className="block text-xs text-ink-400">
          {makes} of {attempts} shots ({percent}%)
          {steals !== undefined && ` · ${some(steals, 'steal')} · ${some(blocks, 'block')}`}
        </span>
      </span>
      <span className="font-display text-3xl tracking-wide">{result === '' ? '–' : result}</span>
    </li>
  );
}

// 3 on 3: a table for each team.
const COLUMNS = [
  ['PTS', 'Points', ({ points }) => points],
  ['FG', 'Shots made and taken', ({ makes, attempts }) => `${makes}/${attempts}`],
  ['REB', 'Rebounds', ({ rebounds }) => rebounds],
  ['AST', 'Assists: passes that led to a basket', ({ assists }) => assists],
  ['STL', 'Steals', ({ steals }) => steals],
  ['BLK', 'Blocks', ({ blocks }) => blocks],
];
// ... and by NBA rules
const FREE_THROWS = ['FT', 'Free throws made and taken', ({ freeMakes, freeThrows }) => `${freeMakes}/${freeThrows}`];
const FOULS = ['PF', 'Personal fouls', ({ fouls }) => fouls];
const NBA_COLUMNS = [...COLUMNS.slice(0, 2), FREE_THROWS, ...COLUMNS.slice(2), FOULS];
function Team({ side, isYours }) {
  const columns = side.fouls === undefined ? COLUMNS : NBA_COLUMNS;
  return (
    <li className="overflow-x-auto rounded-2xl border border-white/10 bg-white/5 px-2 pt-2 pb-2.5 sm:px-3">
      <table className="w-full text-right text-[11px] tabular-nums sm:text-sm">
        <thead>
          <tr className="text-[9px] text-ink-400 sm:text-[10px] sm:tracking-wider">
            <th className="pb-1 text-left font-display text-xs font-normal tracking-wide whitespace-nowrap text-white sm:text-lg">{isYours ? 'YOUR TEAM' : `TEAM ${side.character.shortName}`} <span className="text-gold">{side.result}</span></th>
            {columns.map(([short, long]) => <th key={short} className="pb-1 pl-1 font-bold sm:w-12 sm:pl-0"><abbr title={long} className="no-underline">{short}</abbr></th>)}
          </tr>
        </thead>
        <tbody>
          {side.lines.map((line) => (
            <tr key={line.character.id}>
              <td className="flex items-center gap-1.5 py-0.5 text-left font-semibold sm:gap-2">
                <Badge character={line.character} className="size-5 rounded-md text-xs max-[380px]:!hidden sm:size-6" />
                <span className="truncate">{line.character.shortName}</span>
              </td>
              {columns.map(([short, , value]) => <td key={short} className={`pl-1 sm:pl-0 ${short === 'PTS' ? 'font-bold text-gold' : 'text-ink-300'}`}>{value(line)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </li>
  );
}

// sides: [{ character, result: 'H-O-R' or 11, ... }], yours first (match/*.js, sides())
export default function VersusResults({ mode, won, sides, record, ...actions }) {
  const { shortName } = sides[1].character;
  const title = won ? 'YOU WIN!' : mode.teams ? `TEAM ${shortName} WINS` : `${shortName} WINS`;
  const Side = mode.teams ? Team : Player;
  return (
    <div className="pointer-events-auto absolute inset-0 z-40 grid place-items-center overflow-y-auto bg-black/65 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Results">
      <div className="w-full max-w-xl min-w-0 rounded-3xl glass p-4 animate-pop sm:p-8">
        <p className="text-xs font-bold tracking-[0.3em] text-ink-400">{mode.icon} {mode.name.toUpperCase()} · FINAL</p>
        <h2 className={`mt-2 font-display leading-none tracking-wide ${mode.teams ? 'text-5xl sm:text-6xl' : 'text-6xl sm:text-7xl'} ${won ? 'text-green-window' : ''}`} data-testid="final-score">{title}</h2>
        <ul className="mt-5 flex flex-col gap-2.5">
          {sides.map((side, i) => <Side key={side.character.id} side={side} isYou={i === 0} isYours={i === 0} />)}
        </ul>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Stat label="GAMES WON" value={record?.score ?? 0} />
          <Stat label="GAMES LOST" value={record?.losses ?? 0} />
        </div>
        <ResultButtons {...actions} />
      </div>
    </div>
  );
}
