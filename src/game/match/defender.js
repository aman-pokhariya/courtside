// A computer player without the ball, against the one who has it: stays between
// them and the rim, jumps at shots (and sometimes at fakes), grabs at the ball.
import { inFront, isShielded } from '../play/defence.js';
import { LAYUPS } from '../play/moves/layup.js';
import { airTime, CROUCH } from '../play/moves/jump.js';
import { REACH_RANGE } from '../play/moves/reach.js';
import { clamp, flatDistance, rimDistance } from '../play/space.js';
import { getMeterSpeed, METER_CENTER } from '../modes/scoring.js';
import { getDifficulty, goTo, shotChance, stop } from './brain.js';

const WAIT_AT = 7.7;   // metres from the rim: just inside the arc
const CLOSE_OUT = 2.4; // m/s: not faster at somebody with the ball, or they just run past

const looksLikeShot = ({ action }) => action === 'charging' || action === 'queued' || action === 'faking';

export class Defender {
  constructor(player, game) {
    Object.assign(this, { player, game });
    this.level = getDifficulty(game.levelOf(player));
    this.wary = 0;                  // grows with every fake they see: they learn from it
    this.reset();
  }

  reset() {
    this.seen = { x: 0, z: 0 };     // how fast the opponent runs, noticed a little late
    this.jumpAt = null;             // seconds until they jump
    this.watched = null;            // the shot (or fake) they have already thought about
    this.nextGrab = 0.8 + this.game.random() * this.level.steal * this.game.caution * 0.7;
    this.fooled = 0;                // seconds that they still run the wrong way
    this.crosses = 0;               // crossovers they have seen in this attack
    this.man = null;                // whom they guard ...
    this.room = 1;                  // ... and how many metres they leave them now
    this.wary *= 0.7;
  }

  // man: the opponent they guard
  update(dt, man) {
    const { player, game, level } = this;
    const { court, random } = game;
    player.pace = level.pace;
    player.guarding = man.position;
    this.look(dt, man);
    this.nextGrab -= dt;
    this.room = this.man === man ? this.room - CLOSE_OUT * dt : flatDistance(player.position, man.position);
    this.man = man;
    if (player.action !== 'free') return;

    this.think(man, dt);
    if (this.jumpAt !== null && (this.jumpAt -= dt) <= 0) {
      this.jumpAt = null;
      court.jump(player);
      return;
    }
    this.follow(man);
    // Not while they run past (a miss would leave the way free), and not at a ball
    // behind their body.
    const isChance = court.ball.holder === man && man.action === 'free' && !game.isProtected(man) && (man.speed < 4.4 || inFront(player, man, game.rim) < 0);
    if (isChance && this.nextGrab <= 0 && flatDistance(player.position, man.position) < REACH_RANGE - 0.35 && !isShielded(player, man, court.ball.position)) {
      this.nextGrab = level.steal * game.caution * (0.6 + random() * 0.9);
      court.reach(player, level.tell);
    }
  }

  // The player they guard changes hands right in front of them. Sometimes they go
  // with the first hand, but not again and again.
  seesCross(man) {
    const { player, game, level, seen } = this;
    if (this.man !== man || player.action !== 'free' || this.fooled > 0 || game.state.mustClear || flatDistance(player.position, man.position) > 2.5) return;
    const { stats: { handles }, signature } = man.character;
    const chance = clamp((handles - 62) / 90, 0.05, 0.45) * level.falls * (signature?.id === 'ankle-breaker' ? 1.25 : 1) * 0.55 ** this.crosses;
    this.crosses += 1;
    if (game.random() > chance) return;
    const toLeft = -man.hand * 3.4; // m/s, to the side the ball came from
    seen.x = Math.cos(man.yaw) * toLeft;
    seen.z = -Math.sin(man.yaw) * toLeft;
    this.fooled = level.reaction * (0.5 + handles / 100);
  }

  // 3 on 3, and somebody else has the ball: between their own opponent and the
  // rim, with a step toward the ball. The further away it is, the more room;
  // close to the rim there is none.
  cover(dt, man, holder) {
    const { player, game, seen, level } = this;
    const { rim } = game;
    player.pace = level.pace;
    player.guarding = player.lookAt = holder.position;
    this.jumpAt = this.watched = this.man = null;
    this.look(dt, man);
    if (player.action !== 'free') return;
    const ahead = 0.16 + level.reaction * 0.3;
    const x = man.position.x + seen.x * ahead;
    const z = man.position.z + seen.z * ahead;
    const distance = Math.hypot(x - rim.x, z - rim.z) || 1;
    const away = flatDistance(man.position, holder.position) || 1;
    const room = distance < 6.5 ? 1 : clamp(0.9 + (away - 3) * 0.34, 1.1, distance * 0.6);
    const gap = Math.min(room, distance * 0.6) / distance;
    const shift = Math.min(0.9, away * 0.1) / away;
    const spot = {
      x: x + (rim.x - x) * gap + (holder.position.x - x) * shift,
      z: z + (rim.z - z) * gap + (holder.position.z - z) * shift,
    };
    const far = flatDistance(player.position, spot);
    goTo(player, spot.x, spot.z, { gear: far > 1.2 + level.alert * 0.6 ? 'sprint' : 'run', near: 0.25, brake: 0.9 });
  }

  // What the opponent does is noticed with a delay. A sharp cut fools them: they
  // go on the wrong way for a moment, longer against good ball handlers.
  look(dt, man) {
    const { seen, level } = this;
    const { velocity } = man;
    this.fooled -= dt;
    if (this.fooled > 0) return;
    // Whoever still has to go behind the arc can't surprise anybody.
    const isCut = !this.game.state.mustClear && velocity.x * seen.x + velocity.z * seen.z < 0 && man.speed > 2.6 && Math.hypot(seen.x, seen.z) > 2.6;
    if (isCut && this.fooled < -0.8) {
      this.fooled = level.reaction * (0.4 + man.character.stats.handles / 90);
      return;
    }
    const notice = 1 - Math.exp(-dt / level.reaction);
    seen.x += (velocity.x - seen.x) * notice;
    seen.z += (velocity.z - seen.z) * notice;
  }

  // A shot, a layup or a fake: jump or stay down?
  think(man, dt) {
    const { player, game, level } = this;
    const { random } = game;
    const layup = man.action === 'layup';
    if (!layup && !looksLikeShot(man)) {
      this.watched = null;
      if (man.action === 'free') this.jumpAt = null;
      return;
    }
    if (this.watched) {
      this.watched.time += dt;
      return;
    }
    this.watched = { time: 0 };
    if (flatDistance(player.position, man.position) > (layup ? 2.4 : 2)) return;
    const fake = man.action === 'faking';
    const jumps = fake ? level.bite * 0.55 ** this.wary : level.contest * 0.88 ** this.wary;
    if (fake) this.wary += 1;
    if (random() > jumps) return;
    // The top of the jump should be just before the ball leaves the hand.
    const until = layup ? LAYUPS[man.move.kind].release : (METER_CENTER / getMeterSpeed(man.character)) + 0.2;
    const error = (random() - 0.5) * 2 * level.timing;
    this.jumpAt = fake ? level.reaction * 0.7 : Math.max(level.reaction * 0.6, until - CROUCH - airTime(player.character) / 2 + error);
  }

  // They have to go behind the arc before they may shoot: be there first, and
  // wait for them on their way.
  waitAtArc(man) {
    const { player, game: { rim } } = this;
    const [dx, dz] = [man.position.x - rim.x, man.position.z - rim.z];
    const isUnder = Math.hypot(dx, dz) < 2;
    const [x, z] = isUnder ? [dx * 0.4, 1] : [dx, Math.max(dz, 0.12 * Math.abs(dx))];
    const length = Math.hypot(x, z);
    goTo(player, rim.x + (x / length) * WAIT_AT, rim.z + (z / length) * WAIT_AT, { gear: 'sprint', near: 0.25, brake: 1 });
  }

  // Between the opponent and the rim.
  follow(man) {
    const { player, game, seen, level } = this;
    const { rim, hoop } = game;
    player.lookAt = man.position;
    if (game.state.mustClear) return this.waitAtArc(man);
    if (this.fooled > 0) {
      const speed = Math.hypot(seen.x, seen.z) || 1;
      return Object.assign(player.wish, { x: seen.x / speed, z: seen.z / speed, gear: 'run' });
    }
    const ahead = 0.16 + level.reaction * 0.3;
    const x = man.position.x + seen.x * ahead;
    const z = man.position.z + seen.z * ahead;
    const distance = Math.hypot(x - rim.x, z - rim.z) || 1;
    // Closer to good shooters; more room for someone who can't shoot from there.
    const threat = shotChance(man.character, game.court.zoneOf(man).zone, 'medium');
    let gap = clamp(0.95 + (distance - 7) * 0.08, 0.85, 1.5) + clamp(0.42 - threat, 0, 0.3) * 3;
    this.room = Math.max(this.room, gap);
    gap = Math.min(looksLikeShot(man) ? 0.8 : this.room, distance * 0.6);
    const spot = { x: x + ((rim.x - x) / distance) * gap, z: z + ((rim.z - z) / distance) * gap };
    const beaten = rimDistance(player.position, hoop) > rimDistance(man.position, hoop) - 0.3;
    if (beaten) this.cutOff(man, spot);
    const far = flatDistance(player.position, spot);
    // Right in front of them: hold the ground (sliding), so they have to go around.
    const squareUp = !beaten && inFront(player, man, rim) > 0.86 && flatDistance(player.position, man.position) < 1.7;
    const late = far > level.alert * (man.speed > 5 ? 1 : 1.4) || (beaten && far > level.alert * 0.55);
    return goTo(player, spot.x, spot.z, { gear: late && !squareUp ? 'sprint' : 'run', near: 0.14, brake: 0.8 });
  }

  // The opponent got past: run to the first point on their way to the rim that
  // can be reached before them.
  cutOff(man, spot) {
    const { player, game: { rim } } = this;
    const distance = flatDistance(man.position, rim) || 1;
    const [dx, dz] = [(rim.x - man.position.x) / distance, (rim.z - man.position.z) / distance];
    const [theirs, mine] = [Math.max(3, man.speed), 8 * player.speedFactor * player.pace];
    for (let t = 0.1; t < 1.4; t += 0.1) {
      const go = Math.min(distance - 0.7, theirs * t + 0.75);
      spot.x = man.position.x + dx * go;
      spot.z = man.position.z + dz * go;
      if (flatDistance(player.position, spot) < mine * t) return;
    }
  }
}

// ---- a ball that nobody has ------------------------------------------------------
// Where will it come down to a height where it can be caught, and when?
export function landing(ball, height) {
  const { position: p, velocity: v } = ball;
  let [x, y, z, vx, vy, vz] = [p.x, p.y, p.z, v.x, v.y, v.z];
  const dt = 1 / 30;
  for (let t = 0; t < 2.2; t += dt) {
    if (y <= height && vy <= 0) return { x, z, time: t };
    x += vx * dt;
    z += vz * dt;
    y += vy * dt - 0.5 * 15.5 * dt * dt;
    vy -= 15.5 * dt;
    if (y < 0.12) {
      y = 0.12;
      vy = Math.abs(vy) * 0.56;
      vx *= 0.78;
      vz *= 0.78;
    }
  }
  return { x, z, time: 0 };
}

// Runs to a loose ball, and jumps for a high one.
export function goForBall(player, game) {
  const { court } = game;
  const { ball } = court;
  if (player.action !== 'free') return stop(player);
  player.guarding = null;
  const spot = landing(ball, 1.9 * player.heightScale);
  goTo(player, spot.x, spot.z, { gear: 'sprint', near: 0.2, brake: 0.9 });
  const above = ball.position.y > 2.25 * player.heightScale && ball.velocity.y < 0.5;
  if (above && ball.position.y < 3.15 * player.heightScale && flatDistance(player.position, ball.position) < 1.1) court.jump(player);
  return undefined;
}

// While a shot is in the air: to where most rebounds come down.
export function waitForRebound(player, game, index = 0) {
  const { rim } = game;
  if (player.action !== 'free') return stop(player);
  const [dx, dz] = [player.position.x - rim.x, player.position.z - rim.z];
  const away = Math.hypot(dx, dz) || 1;
  const wanted = 1.9 + index * 0.7;
  player.guarding = null;
  player.lookAt = rim;
  if (away > wanted) goTo(player, rim.x + (dx / away) * wanted, rim.z + Math.max(0.3, dz / away) * wanted, { gear: 'run', near: 0.3 });
  else stop(player);
  return undefined;
}
