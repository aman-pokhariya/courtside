// A computer player with the ball. It looks for the best thing to do: a jump
// shot, a drive to the rim, a fake or a step-back. How good each of them is
// depends on the ratings of the legend and on how close the defender is.
import { getShotZone, withoutDunk } from '../modes/scoring.js';
import { chooseFinish } from '../play/moves/layup.js';
import { flatDistance, rimDistance } from '../play/space.js';
import { getDifficulty, goTo, Release, shotChance, stop } from './brain.js';

const OUTSIDE = 10;       // metres from the rim: a bit behind the arc
const DRIVE_SECONDS = 2.4;

export class Attacker {
  constructor(player, game) {
    Object.assign(this, { player, game });
    this.difficulty = game.levelOf(player);
    this.reset();
  }

  reset() {
    this.plan = null;
    this.release = null;
    this.held = 0;          // seconds with the ball
    this.faked = 0;
  }

  get rim() {
    return this.game.rim;
  }

  // Lets go of the button in time; the chance depends on the defender.
  shootWhenReady() {
    const { player, difficulty, game: { court, random, style } } = this;
    this.release = new Release(player, court, () => shotChance(player.character, player.charge.zone.zone, difficulty, court.pressureOn(player), style.skill), random);
  }

  update(dt) {
    const { player, game } = this;
    this.held += dt;
    if (player.isCharging && !this.release) this.shootWhenReady();
    if (this.release) {
      stop(player);
      if (this.release.update()) this.release = null;
      return;
    }
    if (player.action !== 'free') return stop(player);
    player.holdsShoot = false;
    if (game.state.mustClear) return this.clear();
    if (game.mustShoot) return this.shoot(); // the shot clock runs out
    this.plan ??= this.choose();
    this.plan.time += dt;
    this[this.plan.kind](dt);
    if (player.action !== 'free') this.plan = null;
  }

  // Back behind the arc after a steal or a rebound.
  clear() {
    const { player, rim, game } = this;
    const open = game.wayOut?.(player); // a teammate who is there already
    if (open) return game.court.pass(player, open);
    const { x, z } = player.position;
    const away = flatDistance(player.position, rim) || 1;
    // The nearest way out, but not along the baseline.
    const out = Math.max(0.35, (z - rim.z) / away);
    const across = ((x - rim.x) / away || 0.01);
    const length = Math.hypot(across, out);
    goTo(player, rim.x + (across / length) * (OUTSIDE + 0.6), rim.z + (out / length) * (OUTSIDE + 0.6), { gear: this.closest() < 2 ? 'sprint' : 'run' });
    return undefined;
  }

  closest() {
    return Math.min(...this.game.opponentsOf(this.player).map((other) => flatDistance(other.position, this.player.position)), 99);
  }

  // What to do next? Everything gets a value: points times the chance to score.
  choose() {
    const { player, rim, game, difficulty } = this;
    const { court, random } = game;
    const { character, position } = player;
    const pressure = court.pressureOn(player);
    const distance = rimDistance(position, game.hoop);
    const here = court.isGuarded(player) ? withoutDunk(court.zoneOf(player)) : court.zoneOf(player);
    const value = (zone, three, bothered) => (three ? 2 : 1) * shotChance(character, zone, difficulty, bothered, skill);
    // A step-back of 1.9 m
    const share = (distance + 1.9 * player.speedFactor) / (distance || 1);
    const back = getShotZone(character, rim.x + (position.x - rim.x) * share, rim.z + (position.z - rim.z) * share, game.hoop.rim);
    const { handles, speed, inside } = character.stats;
    const lane = 0.36 + (handles + speed) / 620 + inside / 900; // getting past the defender works with skill
    const patience = game.patience(this.held);
    const { careful, dribbling, luck, skill } = game.style;
    const pass = game.bestPass?.(player);
    const options = [
      ['shoot', value(here.zone, here.three, pressure) - careful * patience],
      ['drive', distance > 2.4 ? (lane - 0.06 * pressure) * getDifficulty(difficulty).drive : 0],
      ['back', pressure > 0.25 ? value(back.zone, back.three, Math.max(0, pressure - 0.4)) * 0.92 : 0],
      ['pump', pressure > 0.2 && this.faked < 2 ? 0.52 : 0],
      ['dance', distance > 5 ? dribbling + 0.35 * patience : 0.1],
      ['pass', pass ? pass.value : 0],
    ];
    let best = options[0];
    for (const option of options) {
      option[1] *= 1 - luck + 2 * luck * random();
      if (option[1] > best[1]) best = option;
    }
    return { kind: best[0], to: pass?.to, time: 0, side: random() < 0.5 ? -1 : 1, until: 0.45 + random() * 0.9, slow: 0 };
  }

  pass() {
    this.game.court.pass(this.player, this.plan.to);
    this.plan = null;
  }

  // Dribbles sideways and looks for a gap.
  dance() {
    const { player, plan, rim, game } = this;
    const { x, z } = player.position;
    const away = flatDistance(player.position, rim) || 1;
    const [ox, oz] = [(x - rim.x) / away, (z - rim.z) / away];
    if (Math.abs(x) > 7.5 && Math.sign(x) === Math.sign(plan.side * oz)) plan.side *= -1; // not into the corner
    const out = Math.min(0.5, Math.max(-0.5, (OUTSIDE - 0.4 - away) * 0.4)) * (away > 6 ? 1 : 0);
    const [wx, wz] = [oz * plan.side + ox * out, -ox * plan.side + oz * out];
    const length = Math.hypot(wx, wz) || 1;
    Object.assign(player.wish, { x: wx / length, z: wz / length, gear: 'run' });
    // A gap? Shoot at once.
    if (plan.time > 0.25 && game.court.pressureOn(player) < 0.12 && game.court.zoneOf(player).zone !== 'deep') plan.kind = 'shoot';
    else if (plan.time > plan.until) this.plan = null;
  }

  shoot() {
    stop(this.player);
    this.game.court.pressShoot(this.player);
    this.plan = null;
  }

  back() {
    const { player, game } = this;
    // The button stays down, so the shot follows by itself.
    player.holdsShoot = true;
    stop(player);
    game.court.stepBack(player);
    this.plan = null;
  }

  pump() {
    this.faked += 1;
    stop(this.player);
    this.game.court.fake(this.player);
    this.plan = null;
  }

  // To the rim, past the defender.
  drive(dt) {
    const { player, plan, rim, game } = this;
    const { court, hoop } = game;
    const distance = rimDistance(player.position, hoop);
    const [tx, tz] = [(rim.x - player.position.x) / (distance || 1), (rim.z - player.position.z) / (distance || 1)];
    let way = null;
    for (const other of game.opponentsOf(player)) {
      const [ox, oz] = [other.position.x - player.position.x, other.position.z - player.position.z];
      if (player.heft > other.heft * 1.5) continue; // straight through
      const ahead = ox * tx + oz * tz;
      const beside = ox * tz - oz * tx; // to the left of the way
      if (ahead > 0.1 && ahead < 2.6 && Math.abs(beside) < 0.95 && (!way || ahead < way.ahead)) way = { ahead, beside };
    }
    // Round the side where there's more room; keeps the side once chosen.
    if (way && plan.time < 0.1) plan.side = way.beside > 0 ? -1 : 1;
    const angle = way ? Math.atan2(1.05 + Math.abs(way.beside) * 0.2, Math.max(0.5, way.ahead)) * plan.side : 0;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    Object.assign(player.wish, { x: tx * cos + tz * sin, z: tz * cos - tx * sin, gear: 'sprint' });

    // Somebody helps against you? Then somebody else is free.
    const open = way?.ahead < 1.9 && plan.time > 0.35 && game.bestPass?.(player);
    if (open && open.value > 0.72) {
      Object.assign(plan, { kind: 'pass', to: open.to });
      return;
    }

    const finish = chooseFinish(player, hoop, { blocked: court.isGuarded(player) });
    if (finish === 'dunk' || (finish && distance < (way ? 3.6 : 2.7))) {
      court.pressShoot(player);
      return;
    }
    // Stuck behind the defender: something else.
    plan.slow = player.speed < 2.2 && plan.time > 0.4 ? plan.slow + dt : 0;
    if (plan.slow > 0.25 || plan.time > DRIVE_SECONDS) this.plan = { ...this.choose(), kind: distance < 7 ? (game.random() < 0.5 ? 'back' : 'shoot') : 'dance' };
  }
}
