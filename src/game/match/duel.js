// 1 on 1: half court, first to 11. After a basket the other one gets the ball at
// the top of the arc.
import { goForBall, waitForRebound } from './defender.js';
import { HalfCourtGame, TOP } from './halfCourt.js';

const AFTER_POINT = 1.5; // seconds until both walk back

export class DuelGame extends HalfCourtGame {
  placesFor(team) {
    return new Map(this.players.map((player) => [player, player.team === team ? TOP : { x: TOP.x, z: TOP.z - 1.7 }]));
  }

  afterBasket(team) {
    return { phase: 'scored', ball: 1 - team, mustClear: false };
  }

  wait() {
    if (this.time > AFTER_POINT) this.toPlaces(this.state.ball);
  }

  withoutBall(dt, player, holder) {
    if (holder) this.brains.get(player).defend.update(dt, holder);
    else if (this.court.ball.shot) waitForRebound(player, this);
    else goForBall(player, this);
  }

  board() {
    const [me, rival] = this.players.map(({ character }) => character);
    const { scores } = this.state;
    return { leftLabel: me.shortName, leftValue: scores[0], rightLabel: rival.shortName, rightValue: scores[1], center: 'VS', accent: me.accent, line1: '1 AGAINST 1', line2: `FIRST TO ${this.goal}` };
  }
}
