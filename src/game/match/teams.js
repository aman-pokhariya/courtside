// 3 on 3: who plays with whom, and what they wear.
import { ROSTER } from '../characters/roster.js';

// How many points a legend adds to their team in a game to 21. Measured: the
// computer played 1020 games with random teams. Tall with a good shot is best.
const ADDS = { durant: 2.5, lebron: 0.6, jordan: 0.5, bird: -0.3, kobe: -0.5, shaq: -0.5, curry: -0.9, iverson: -1.2 };
export const strengthOf = (ids) => ids.reduce((sum, id) => sum + (ADDS[id] ?? 0), 0);

const isTall = (id) => ROSTER.find((character) => character.id === id).heightM > 2.03;

function pairs(list) {
  return list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b]));
}

// Your legend and the opponent you picked are the captains. Everybody else is
// mixed so that both teams are about equally strong and have somebody tall.
// Returns the two teammates of each captain: { mates: [id, id], rivals: [id, id] }.
export function mixTeams(characterId, rivalId, random = Math.random) {
  const free = ROSTER.map(({ id }) => id).filter((id) => id !== characterId && id !== rivalId);
  const options = pairs(free).flatMap((mates) => pairs(free.filter((id) => !mates.includes(id))).map((rivals) => {
    const teams = [[characterId, ...mates], [rivalId, ...rivals]];
    const short = teams.filter((team) => !team.some(isTall)).length;
    return { mates, rivals, unfair: Math.abs(strengthOf(teams[0]) - strengthOf(teams[1])) + short * 20 };
  })).sort((a, b) => a.unfair - b.unfair);
  const { mates, rivals } = options[Math.floor(random() * Math.ceil(options.length / 4))];
  return { mates, rivals };
}

// ---- kits --------------------------------------------------------------------
export function isLight(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 > 0.7;
}

// The shirt and shorts of a captain, for the whole team. Shoes, socks and
// sleeves stay everybody's own.
function uniformOf({ id, kit }) {
  const { jersey, trim, number, numberOutline, shorts, shortsTrim, wordmark, pinstripes } = kit;
  return { jersey, trim, number, numberOutline, shorts, shortsTrim, wordmark, pinstripes, stripes: id };
}

// The same with white and the team colour swapped.
function secondUniformOf(captain) {
  const { kit } = captain;
  if (isLight(kit.jersey)) return { ...uniformOf(captain), jersey: kit.trim, shorts: kit.trim, trim: '#ffffff', shortsTrim: '#ffffff', number: '#ffffff', numberOutline: kit.trim };
  return { ...uniformOf(captain), jersey: '#f2f2ef', shorts: '#f2f2ef', trim: kit.jersey, shortsTrim: kit.jersey, number: kit.jersey, numberOutline: isLight(kit.trim) ? kit.jersey : kit.trim };
}

// One team in white and one in colour, so you always know who's who. You keep
// your own kit.
export function teamUniforms(mine, theirs) {
  const same = isLight(mine.kit.jersey) === isLight(theirs.kit.jersey);
  return [uniformOf(mine), same ? secondUniformOf(theirs) : uniformOf(theirs)];
}

export const wear = (character, uniform) => ({ ...character, kit: { ...character.kit, ...uniform } });
