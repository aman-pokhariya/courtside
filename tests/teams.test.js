// Who plays with whom in 3 on 3, and what they wear (src/game/match/teams.js, cast.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import { getCharacter, ROSTER } from '../src/game/characters/roster.js';
import { getCast } from '../src/game/match/cast.js';
import { isLight, mixTeams, strengthOf, teamUniforms, wear } from '../src/game/match/teams.js';
import { getMode } from '../src/game/modes/modes.js';

const everyPair = ROSTER.flatMap((a) => ROSTER.filter((b) => b !== a).map((b) => [a, b]));

test('teams are mixed fairly: six different legends, about equally strong, somebody tall in each', () => {
  for (const [{ id: mine }, { id: rival }] of everyPair) for (const random of [0, 0.5, 0.999]) {
    const { mates, rivals } = mixTeams(mine, rival, () => random);
    const teams = [[mine, ...mates], [rival, ...rivals]];
    assert.equal(new Set(teams.flat()).size, 6, teams.join(' | '));
    const [ours, theirs] = teams.map(strengthOf);
    assert.ok(Math.abs(ours - theirs) < 3.2, `${teams.join(' | ')}: ${ours.toFixed(1)} against ${theirs.toFixed(1)}`);
    for (const team of teams) assert.ok(team.some((id) => getCharacter(id).heightM > 2.03), team.join());
  }
});

test('one team wears white and the other one a colour, and you keep your own kit', () => {
  for (const [mine, rival] of everyPair) {
    const [ours, theirs] = teamUniforms(mine, rival);
    assert.notEqual(isLight(ours.jersey), isLight(theirs.jersey), `${mine.id} against ${rival.id}`);
    assert.equal(ours.jersey, mine.kit.jersey);
    for (const { jersey, number } of [ours, theirs]) assert.notEqual(jersey.toLowerCase(), number.toLowerCase(), `${mine.id} against ${rival.id}: the number can't be read`);
  }
});

test('a uniform changes the shirt and the shorts, not the shoes or the number', () => {
  const [curry, jordan] = ['curry', 'jordan'].map(getCharacter);
  const [ours] = teamUniforms(curry, jordan);
  const before = structuredClone(jordan.kit);
  const dressed = wear(jordan, ours);
  assert.equal(dressed.kit.jersey, curry.kit.jersey);
  assert.equal(dressed.kit.shoes, jordan.kit.shoes);
  assert.equal(dressed.number, jordan.number);
  assert.equal(dressed.id, 'jordan');
  assert.deepEqual(jordan.kit, before, 'the original stays as it is');
});

test('who else is on the court', () => {
  const picked = { characterId: 'curry', rivalId: 'jordan', teams: { mates: ['shaq', 'kobe'], rivals: ['kyrie', 'durant'] } };
  assert.deepEqual(getCast(getMode('shootaround'), picked), []);
  assert.deepEqual(getCast(getMode('one-on-one'), picked), [{ id: 'jordan', team: 1 }]);
  const cast = getCast(getMode('three-on-three'), picked);
  assert.deepEqual(cast.map(({ id, team }) => `${id} ${team}`), ['shaq 0', 'kobe 0', 'jordan 1', 'kyrie 1', 'durant 1']);
  assert.equal(new Set(cast.map(({ uniform }) => uniform.jersey)).size, 2);
});
