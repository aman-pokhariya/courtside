// Dev-only: shows one legend in the turntable (not part of the game build).
//   ?id=shaq            legend
//   &still=1            no spin, no celebration (add &celebrate=1 to keep it)
//   &view=face|torso|legs|full   close-ups
//   &angle=0.6          fixed turn (radians)
//   ?lineup=curry,jordan,kobe,lebron   several legends side by side (&turn=0.35)
import { createRoot } from 'react-dom/client';
import CharacterPreview from '../CharacterPreview.jsx';
import { getCharacter } from '../roster.js';
import Lineup from './Lineup.jsx';

const params = new URLSearchParams(window.location.search);
const root = createRoot(document.getElementById('root'));

if (params.has('lineup')) {
  const ids = params.get('lineup').split(',').filter(Boolean);
  root.render(<Lineup ids={ids} turn={params.has('turn') ? Number(params.get('turn')) : 0.35} />);
} else {
  const id = params.get('id') || 'curry';
  const still = params.has('still');
  const angle = params.has('angle') ? Number(params.get('angle')) : null;
  root.render(
    <CharacterPreview
      character={getCharacter(id)}
      className="harness-stage"
      autoRotate={!still}
      celebrate={!still || params.has('celebrate')}
      view={params.get('view') || 'full'}
      angle={angle}
    />,
  );
}
