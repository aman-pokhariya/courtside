// What every computer player can do: walk somewhere, and shoot with a certain
// chance. They use the same moves as you (play/Court.js), so they can't do
// anything that you can't. attacker.js and defender.js build on this.
import { METER_CENTER, ratingFor } from '../modes/scoring.js';
import { clamp } from '../play/space.js';

// skill: how often shots go in, standing free (H-O-R-S-E). inPlay: the same in
// 1 on 1, inTeam: in 3 on 3. reaction: seconds until they notice what you do. pace: how fast they
// run. contest: how often they jump at a real shot, bite: at a fake. steal:
// seconds between two grabs at the ball. timing: how badly they time a jump
// (seconds). block: how close the hand has to come to the ball (metres). alert: how
// far they may be out of position before they sprint (metres). drive: how much they
// like to go to the rim.
// The ball in the other hand: tell: seconds in which you can see a grab coming.
// dodge: how often they change hands when you grab, care: how quickly they take the
// ball away from the side you stand on. falls: how easily a crossover fools them.
export const DIFFICULTIES = [
  { id: 'easy', name: 'Easy', skill: 0.72, inPlay: 0.55, inTeam: 0.75, reaction: 0.48, pace: 0.85, contest: 0.35, bite: 0.8, steal: 6, stealing: 0.55, timing: 0.17, block: 0.2, alert: 1.6, drive: 0.75, tell: 0.52, dodge: 0.2, care: 0.7, falls: 1.3 },
  { id: 'medium', name: 'Medium', skill: 0.94, inPlay: 1, inTeam: 1.25, reaction: 0.28, pace: 0.95, contest: 0.62, bite: 0.55, steal: 4.3, stealing: 0.95, timing: 0.12, block: 0.24, alert: 1.2, drive: 1, tell: 0.42, dodge: 0.45, care: 1.6, falls: 1 },
  { id: 'hard', name: 'Hard', skill: 1.16, inPlay: 1.32, inTeam: 1.36, reaction: 0.17, pace: 1.03, contest: 0.88, bite: 0.25, steal: 3.2, stealing: 1.35, timing: 0.07, block: 0.29, alert: 0.65, drive: 1.05, tell: 0.33, dodge: 0.7, care: 2.8, falls: 0.6 },
];
export const getDifficulty = (id) => DIFFICULTIES.find((level) => level.id === id) ?? DIFFICULTIES[1];

// How often a legend scores from a zone (0..1). pressure: how close the defender
// is in a live game (play/defence.js), or null when nobody defends. kind: which of
// the three skills above counts.
const CHANCE = { dunk: 0.97, layup: 0.95, paint: 0.8, mid: 0.72, three: 0.6, deep: 0.42, heave: 0.14 };
export function shotChance(character, zone, difficulty, pressure = null, kind = pressure === null ? 'skill' : 'inPlay') {
  const rating = ratingFor(character.stats, zone) / 100;
  const logo = character.signature?.id === 'logo-range' && zone === 'deep' ? 1.3 : 1;
  const chance = CHANCE[zone] * (0.35 + 0.65 * rating) * logo;
  return clamp(chance * getDifficulty(difficulty)[kind] * (1 - 0.62 * (pressure ?? 0)), 0.03, zone === 'dunk' ? 1 : 0.95);
}

export function stop(player) {
  player.wish.x = player.wish.z = 0;
}

// Heads for a point. True once they are there. brake: metres to slow down.
export function goTo(player, x, z, { gear = 'run', near = 0.3, brake = 1.5 } = {}) {
  const [dx, dz] = [x - player.position.x, z - player.position.z];
  const distance = Math.hypot(dx, dz);
  if (distance < near) {
    stop(player);
    return true;
  }
  const slowly = Math.min(1, 0.2 + distance / brake);
  Object.assign(player.wish, { x: (dx / distance) * slowly, z: (dz / distance) * slowly, gear });
  return false;
}

// Holds the shoot button for a computer player and lets go at the right (or
// wrong) moment. chance(): how likely it goes in, asked just before the green,
// so a defender who gets there in time still counts. The jump shot or layup
// must have begun. Call update() every step; true once the button is up.
export class Release {
  constructor(player, court, chance, random = Math.random) {
    Object.assign(this, { player, court, chance, random, power: null });
  }

  decide() {
    const { random, player: { charge: { window } } } = this;
    const spread = (window.end - window.start) / 2;
    if (random() < this.chance()) return METER_CENTER + (random() - 0.5) * spread * 1.5;
    // A miss: just outside the green, or well outside.
    const by = random() < 0.6 ? 0.055 : 0.12;
    const late = window.end + by < 0.99 && random() < 0.5;
    return late ? window.end + by : Math.max(0.06, window.start - by);
  }

  update() {
    const { player, court } = this;
    if (!player.isCharging) return true;
    const { value, window, direction } = player.charge;
    if (this.power === null && value >= window.start - 0.14) this.power = this.decide();
    if (this.power === null || (value < this.power && direction > 0)) return false;
    court.releaseShoot(player, this.power);
    return true;
  }
}
