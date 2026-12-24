// Who is on the court in a mode, besides you: [{ id, team, uniform }].
import { getCharacter } from '../characters/roster.js';
import { teamUniforms } from './teams.js';

export function getCast(mode, { characterId, rivalId, teams }) {
  if (!mode.versus) return [];
  if (!mode.teams) return [{ id: rivalId, team: 1 }];
  const [ours, theirs] = teamUniforms(getCharacter(characterId), getCharacter(rivalId));
  return [
    ...teams.mates.map((id) => ({ id, team: 0, uniform: ours })),
    ...[rivalId, ...teams.rivals].map((id) => ({ id, team: 1, uniform: theirs })),
  ];
}
