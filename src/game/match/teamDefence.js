// A team that defends: who guards whom, and who helps when somebody gets past.
// Your own player counts too: go to another opponent, and a teammate takes yours.
import { inFront } from '../play/defence.js';
import { flatDistance } from '../play/space.js';

const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
const EVERY = 0.4;       // seconds between two looks at who should guard whom
const LOYAL = 1.5;       // metres that a swap has to be worth
const HELP_SECONDS = 0.6;

export class TeamDefence {
  constructor(game, team) {
    Object.assign(this, { game, team });
    this.reset();
  }

  reset() {
    this.men = new Map();   // defender -> the opponent they guard
    this.wait = 0;
    this.helper = null;     // leaves their own man to stop the ball
    this.helping = 0;
  }

  update(dt, holder) {
    this.wait -= dt;
    this.helping -= dt;
    if (this.wait <= 0) {
      this.wait = EVERY;
      this.match();
    }
    if (this.helper && (this.helping > 0 && this.men.get(this.helper) !== holder)) return;
    this.helper = this.findHelper(holder);
    if (this.helper) this.helping = HELP_SECONDS;
  }

  // The fairest way to share them: short ways, and about the same height.
  match() {
    const { game, team, men } = this;
    const [defenders, attackers] = [game.membersOf(team), game.membersOf(1 - team)];
    let best = null;
    for (const order of ORDERS) {
      let cost = 0;
      defenders.forEach((defender, i) => {
        const man = attackers[order[i]];
        cost += this.way(defender, man) + Math.abs(man.character.heightM - defender.character.heightM) * 3 - (men.get(defender) === man ? LOYAL : 0);
      });
      if (!best || cost < best.cost) best = { cost, order };
    }
    this.men = new Map(defenders.map((defender, i) => [defender, attackers[best.order[i]]]));
  }

  // Metres to the place between an opponent and the rim.
  way(defender, { position }) {
    const { rim } = this.game;
    const distance = flatDistance(position, rim) || 1;
    const share = Math.min(1.2, distance * 0.5) / distance;
    return Math.hypot(position.x + (rim.x - position.x) * share - defender.position.x, position.z + (rim.z - position.z) * share - defender.position.z);
  }

  // Is the one with the ball past their defender, on the way to the rim? Then
  // the closest teammate steps in the way.
  findHelper(holder) {
    const { game, men } = this;
    const { rim } = game;
    const { position, velocity } = holder;
    const guard = [...men.keys()].find((defender) => men.get(defender) === holder);
    const far = flatDistance(position, rim);
    if (!guard || far > 8.5 || game.state.mustClear) return null;
    const [dx, dz] = [(rim.x - position.x) / (far || 1), (rim.z - position.z) / (far || 1)];
    const comes = velocity.x * dx + velocity.z * dz > 2 || far < 3.5;
    const beaten = flatDistance(guard.position, rim) > far - 0.2 || inFront(guard, holder, rim) < 0.4 || guard.action !== 'free';
    if (!comes || !beaten) return null;
    const lane = { x: rim.x - dx * Math.min(2.2, far * 0.5), z: rim.z - dz * Math.min(2.2, far * 0.5) };
    let best = null;
    for (const defender of men.keys()) {
      const distance = flatDistance(defender.position, lane);
      if (defender !== guard && !game.isYours(defender) && defender.action === 'free' && distance < Math.min(7, best?.distance ?? 99)) best = { defender, distance };
    }
    return best?.defender ?? null;
  }
}
