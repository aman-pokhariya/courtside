// A computer player whose teammate has the ball: finds a free place around the
// arc, so there is room and somebody to pass to, and sometimes cuts to the rim.
import { inFront } from '../play/defence.js';
import { flatDistance } from '../play/space.js';
import { getDifficulty, goTo } from './brain.js';

// Places as an angle (0 = straight in front of the rim) and metres from it.
const around = (degrees, radius, inside = false) => ({ x: Math.sin((degrees * Math.PI) / 180) * radius, z: Math.cos((degrees * Math.PI) / 180) * radius, inside });
const PLACES = [
  ...[-76, -40, 0, 40, 76].map((degrees) => around(degrees, 9.85)),
  ...[-64, 64].map((degrees) => around(degrees, 4.4, true)), // beside the paint, for tall players
];
const ROOM = 5.5;         // metres that teammates keep between each other
const CUT_SECONDS = 1.5;

export class Support {
  constructor(player, game) {
    Object.assign(this, { player, game });
    this.level = getDifficulty(game.levelOf(player));
    this.reset();
  }

  reset() {
    this.place = null;                              // where they are going
    this.think = 0;                                 // seconds until they look for a better one
    this.nextCut = 1 + this.game.random() * 2.5;
    this.cutting = 0;                               // seconds that they still run to the rim
    this.side = 1;
  }

  // They have just passed the ball: often a good moment to run to the rim.
  hasPassed() {
    if (this.game.random() < 0.45) this.nextCut = 0;
  }

  // holder: the teammate with the ball
  update(dt, holder) {
    const { player, game, level } = this;
    const { rim } = game;
    player.pace = level.pace;
    player.guarding = null;
    player.lookAt = holder.position;
    if (player.action !== 'free') return;
    this.think -= dt;
    this.nextCut -= dt;
    this.cutting -= dt;
    if (this.cutting > 0) {
      if (goTo(player, rim.x + this.side * 0.9, rim.z + 1.5, { gear: 'sprint', near: 0.8 })) this.cutting = 0;
      return;
    }
    if (this.nextCut <= 0) {
      this.nextCut = 2 + game.random() * 3;
      if (this.canCut(holder)) {
        this.side = Math.sign(player.position.x - rim.x) || 1;
        this.cutting = CUT_SECONDS;
        this.think = 0;
        return;
      }
    }
    if (this.think <= 0) {
      this.place = this.bestPlace(holder);
      this.think = 0.5 + game.random() * 0.5;
    }
    const far = flatDistance(player.position, this.place);
    goTo(player, this.place.x, this.place.z, { gear: far > 4.5 || game.state.mustClear ? 'sprint' : 'run', near: 0.35 });
  }

  // Only if the way is free, and not while somebody else is on it.
  canCut(holder) {
    const { player, game } = this;
    const { rim } = game;
    if (game.state.mustClear || flatDistance(player.position, rim) < 5 || flatDistance(holder.position, rim) < 5.5) return false;
    if (game.membersOf(player.team).some((mate) => mate !== player && flatDistance(mate.position, rim) < 4)) return false;
    const guarded = game.opponentsOf(player).some((other) => flatDistance(other.position, player.position) < 3.2 && inFront(other, player, rim) > 0.8);
    return game.random() < (guarded ? 0.3 : 0.85);
  }

  bestPlace(holder) {
    const { player, game } = this;
    const { rim } = game;
    const { three, inside } = player.character.stats;
    const mates = game.membersOf(player.team).filter((mate) => mate !== player);
    const used = mates.map((mate) => (mate === holder ? holder.position : game.brains.get(mate).support.place ?? mate.position));
    let best = null;
    for (const { x, z, inside: isInside } of PLACES) {
      if (isInside && (game.state.mustClear || inside < three)) continue;
      const place = { x: rim.x + x, z: rim.z + z, isInside };
      let value = -0.22 * flatDistance(player.position, place);
      for (const other of used) value -= Math.max(0, ROOM - flatDistance(other, place)) * 0.9;
      value += isInside ? (inside - three) / 30 - 0.4 : (three - 70) / 60;
      value += 0.25 * Math.min(3, ...game.opponentsOf(player).map((other) => flatDistance(other.position, place)));
      if (this.place && flatDistance(this.place, place) < 0.1) value += 0.8;
      if (!best || value > best.value) best = { ...place, value };
    }
    return best;
  }
}
