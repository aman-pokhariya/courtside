// Looks after the ball of a player who dribbles: changes hands when somebody
// grabs at it, and keeps it away from a defender who stands on that side.
// Computer players do both. Yours does the first one if you switch it on in the
// settings ("Change hands by itself").
import { Vector3 } from 'three';
import { flatDistance, toLocal } from '../play/space.js';

const CLOSE = 2.3;  // metres: closer defenders are watched
const PAUSE = 0.7;  // seconds between two changes
const BY_ITSELF = { dodge: 0.8, reaction: 0.2 };
const where = new Vector3();

export class Handles {
  constructor(player, game, level = BY_ITSELF) {
    Object.assign(this, { player, game, level });
    this.reset();
  }

  reset() {
    this.seen = null;       // the grab they have already thought about
    this.notice = Infinity; // seconds until they do something about it
    this.wait = PAUSE;
  }

  get skill() {
    return this.player.character.stats.handles;
  }

  change() {
    this.wait = PAUSE;
    this.game.court.changeHand(this.player);
  }

  // Somebody grabs at the ball: to the other hand, if they notice it in time.
  react(dt) {
    const { player, game, level } = this;
    const reach = game.court.reachFor(player);
    if (reach && reach !== this.seen) this.notice = game.random() < level.dodge + (this.skill - 85) / 150 ? level.reaction * (0.7 + game.random() * 0.5) : Infinity;
    this.seen = reach;
    if (!reach) return;
    this.notice -= dt;
    if (this.notice > 0 || reach.side !== player.hand || player.action !== 'free') return;
    this.notice = Infinity;
    this.change();
  }

  // Nobody grabs yet: into the hand that is further away from the defender.
  protect(dt) {
    const { player, game, level } = this;
    this.wait -= dt;
    if (this.wait > 0 || player.action !== 'free') return;
    let near = null;
    for (const other of game.opponentsOf(player)) {
      const distance = flatDistance(other.position, player.position);
      if (distance < (near?.distance ?? CLOSE)) near = { other, distance };
    }
    if (!near) return;
    const isOnBallSide = toLocal(where, near.other.position, player).x * player.hand > 0.18;
    const perSecond = isOnBallSide ? level.care * (this.skill / 88) : 0.3;
    if (game.random() < perSecond * dt) this.change();
  }
}
