// H-O-R-S-E against a computer legend. The rules:
//   - you set a shot. If it goes in, the other one has to copy it: from the same
//     spot, or with the same kind of layup
//   - a missed copy costs a letter; whoever has all of H-O-R-S-E loses
//   - if you miss while setting, the other one may set
//   - the last ten shots can't be set again, and there are no dunks (like when
//     the pros play it)
// Plain JavaScript: it plays on a play/Court.js, and runs in the tests too.
import { HOOPS } from '../court/courtConfig.js';
import { describeShot, getShotZone } from '../modes/scoring.js';
import { DEFAULT_RULES } from '../play/Court.js';
import { LAYUPS } from '../play/moves/layup.js';
import { clamp, flatDistance, rimDistance, rimPoint } from '../play/space.js';
import { goTo, Release, shotChance, stop } from './brain.js';

export const WORD = 'HORSE';
export const spell = (count) => WORD.slice(0, count).split('').join('-');
const HOOP = HOOPS[0];
const RIM = rimPoint(HOOP);
export const COPY_RADIUS = 1.1;  // metres around the spot that count as the same place
const SAME_SPOT = 1.5;           // a new shot has to be this far from a used one
const REMEMBERED = 10;           // so many shots can't be set again
const PATIENCE = 6;              // seconds until a computer player that is stuck shoots anyway

// Places the computer likes to shoot from (the left half; the right is the mirror image).
const PLACES = [
  [-10.1, -18], [-7.7, -11.2], [-4.6, -8.9], [0, -8], [-2.9, -13.2], [0, -13.2], [-5.6, -17.6], [-4.6, -14.8], [-2.6, -16.6], [0, -10.6], [-6.4, -7.4], [0, -6.6],
];
// The run-up of each layup: where from, where to, and how far from the rim it begins.
const RUN_UPS = {
  finger: { from: [-1.8, -12.2], reach: 2.5, gear: 'run' },
  floater: { from: [-1.2, -11.2], reach: 3.8, gear: 'run' },
  reverse: { from: [-6.6, -18.1], reach: 2.6, gear: 'run' },
  euro: { from: [-3.4, -10.2], to: [1.6, -17], reach: 3.9, gear: 'sprint' },
  power: { from: [-1, -17.5], reach: 99, gear: 'run' },
};
// What you have to do to copy each layup.
const HOW_TO = {
  finger: 'Run at the rim and press the button close to it.',
  floater: 'Run at the rim and press the button about 3 m before it.',
  reverse: 'Run in from the side, along the baseline.',
  euro: 'Run at the rim and press the button about 3 m before it.',
  power: 'Stand next to the rim and press the button.',
};
const WHY = { early: 'Released too early', late: 'Released too late' };
const fromTheSide = ({ x, z }) => Math.abs(z - RIM.z) < 0.75 * Math.abs(x);

export class HorseGame {
  // players: [you, the computer]. call: something worth telling, watch: who the
  // camera follows, demo: the computer plays for both.
  constructor({ court, players, difficulty = 'medium', random = Math.random, call = () => {}, onChange = () => {}, watch = () => {}, demo = false }) {
    Object.assign(this, { court, players, difficulty, random, call, onChange, watch, demo });
    this.used = [];       // the last shots that were set
    this.plan = null;     // what the computer is doing: { shot, step, wait, time, release }
    this.aside = [false, false];
    this.lookOn = 0;      // seconds until the camera goes to the next shooter
    this.state = {
      setter: 0,          // whose shot has to be copied
      turn: 0,            // who shoots now
      target: null,       // the shot to copy, or null while setting one
      letters: [0, 0],
      makes: [0, 0],
      attempts: [0, 0],
      shots: 0,
      over: false,
      winner: null,
    };
  }

  set(patch) {
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }

  get shooter() {
    return this.players[this.state.turn];
  }

  nameOf(i) {
    return this.players[i].character.name.split(' ')[0];
  }

  // For court.rules
  rules() {
    return {
      ...DEFAULT_RULES,
      noDunks: true,
      hoopFor: () => HOOP,
      ballGoesTo: () => this.shooter,
      canPickUp: (player) => player === this.shooter,
      pickFinish: (player, finish) => this.pickFinish(player, finish),
      allowShot: (player, finish) => this.whyNot(player, finish),
      onShotResolved: (shot) => this.decide(shot),
      onStep: (dt) => this.step(dt),
    };
  }

  start() {
    const [me, rival] = this.players;
    me.place(0, -9.2, RIM);
    rival.place(-3.2, -8, RIM);
    this.beginTurn();
    this.watch(this.shooter);
  }

  beginTurn() {
    const { target } = this.state;
    this.plan = null;
    this.lookOn = 0.75;
    // The ring on the floor, for a jump shot that has to be copied.
    this.court.rules.spot = target && !target.style ? { x: target.x, z: target.z, radius: COPY_RADIUS } : null;
  }

  // A layup becomes the kind that has to be copied.
  pickFinish(player, finish) {
    const style = this.state.target?.style;
    return finish && style && (style !== 'reverse' || fromTheSide(player.position)) ? style : finish;
  }

  // Why this shot is not allowed, or null.
  whyNot(player, finish) {
    const { target } = this.state;
    if (target) return target.style && finish !== target.style ? `${target.label}: ${HOW_TO[target.style]}` : null;
    const same = this.used.some((shot) => (finish ? shot.style === finish : !shot.style && flatDistance(shot, player.position) < SAME_SPOT));
    if (!same) return null;
    return finish ? `You two just had the ${LAYUPS[finish].label.toLowerCase()}. Find another shot.` : 'You two just had this spot. Shoot from somewhere else.';
  }

  // A shot has gone in or missed.
  decide(shot) {
    const { state } = this;
    const i = this.players.indexOf(shot.player);
    const other = 1 - i;
    const add = (list, amount) => list.map((value, k) => (k === i ? value + amount : value));
    const next = { attempts: add(state.attempts, 1), makes: add(state.makes, shot.made ? 1 : 0), shots: state.shots + 1 };
    const [name, otherName] = [this.nameOf(i), this.nameOf(other)];
    if (!state.target) {
      if (shot.made) {
        const { x, z, zone, style = null } = shot;
        next.target = { x, z, zone, style, label: describeShot(shot) };
        next.turn = other;
        this.used = [...this.used, next.target].slice(-REMEMBERED);
        this.call(i === 0 ? { kind: 'set', title: 'IT COUNTS!', sub: `${otherName} has to copy it` } : { kind: 'copy', title: 'YOUR TURN', sub: `Copy it: ${next.target.label}` });
      } else {
        next.setter = next.turn = other;
        this.call({ text: i === 0 ? `${WHY[shot.grade] ?? 'Unlucky bounce'}. ${otherName} sets the next shot.` : `${name} missed. You set the next shot!` });
      }
    } else {
      next.target = null;
      next.turn = state.setter;
      if (shot.made) this.call({ kind: 'copied', title: 'COPIED!', sub: i === 0 ? `${otherName} sets a new shot` : 'Set a new shot' });
      else {
        next.letters = add(state.letters, 1);
        const count = next.letters[i];
        if (count >= WORD.length) Object.assign(next, { over: true, winner: other });
        this.call({ kind: i === 0 ? 'letter' : 'their-letter', title: spell(count), sub: i === 0 ? 'You get a letter' : `${name} gets a letter` });
      }
    }
    this.set(next);
    this.beginTurn();
  }

  get isYourTurn() {
    return this.state.turn === 0;
  }

  // For the score panel, the results and the jumbotron.
  sides() {
    const { letters, makes, attempts, turn, over } = this.state;
    return this.players.map(({ character }, i) => ({ character, letters: letters[i], result: spell(letters[i]), makes: makes[i], attempts: attempts[i], active: !over && turn === i }));
  }

  // What a shot is worth, for the shot meter: nothing here.
  pointsOf() {
    return '';
  }

  // There is no time and there are no points.
  clock() {
    return { main: '--', label: '' };
  }

  board() {
    const { letters } = this.state;
    const [me, rival] = this.players.map(({ character }) => character);
    return {
      leftLabel: me.shortName,
      leftValue: WORD.slice(0, letters[0]) || '-',
      rightLabel: rival.shortName,
      rightValue: WORD.slice(0, letters[1]) || '-',
      center: 'VS',
      accent: me.accent,
      line1: 'H-O-R-S-E',
      line2: this.task.toUpperCase(),
    };
  }

  // One line that says what is going on.
  get task() {
    const { turn, target, over, winner } = this.state;
    if (over) return winner === 0 ? 'You win!' : `${this.nameOf(1)} wins`;
    if (turn === 0) return target ? `Copy it: ${target.label}` : 'Your shot: make any shot';
    return target ? `${this.nameOf(1)} copies: ${target.label}` : `${this.nameOf(1)} sets a shot`;
  }

  // ---- the computer -------------------------------------------------------------
  step(dt) {
    const { state, players, shooter } = this;
    // First see the ball go in (or not), then look at the next shooter.
    if (this.lookOn > 0 && (this.lookOn -= dt) <= 0 && !state.over) this.watch(shooter);
    if (state.over || this.court.locked) {
      players.forEach(stop);
      return;
    }
    // Whoever picked up the ball hands it to the shooter.
    const { ball } = this.court;
    if (ball.holder && ball.holder !== shooter && ball.holder.action === 'free' && !ball.shot) ball.passTo(shooter, 0);
    this.standAside(1 - state.turn);
    if (state.turn === 1 || this.demo) this.play(shooter, dt);
  }

  // Whoever is not shooting waits a little behind and beside the shooter. When
  // there is a spot to copy, they are close to it when it's their turn.
  standAside(i) {
    const { players, shooter } = this;
    const player = players[i];
    if (player.action !== 'free') return;
    const { target } = this.state;
    const { x, z } = target && !target.style ? target : shooter.position;
    const away = flatDistance({ x, z }, RIM) || 1;
    const [bx, bz] = [(x - RIM.x) / away, (z - RIM.z) / away];
    const side = x > 0 ? -1 : 1; // toward the middle of the court
    const place = { x: clamp(x + bx * 1.4 + bz * 2.8 * side, -12, 12), z: clamp(z + bz * 1.4 - bx * 2.8 * side, -19.5, 2) };
    player.lookAt = shooter.position;
    // Don't trot along with every small step of the shooter.
    if (flatDistance(player.position, place) > 3 || flatDistance(player.position, shooter.position) < 1.7) this.aside[i] = true;
    if (this.aside[i] && !goTo(player, place.x, place.z)) return;
    this.aside[i] = false;
    stop(player);
  }

  choose() {
    const { target } = this.state;
    const { character } = this.shooter;
    const mirror = () => (this.random() < 0.5 ? -1 : 1);
    if (target) return target.style ? { style: target.style, side: mirror() } : target;
    const free = (test) => !this.used.some(test);
    const options = [
      ...PLACES.map(([x, z]) => {
        const side = mirror();
        return { x: x * side, z, zone: getShotZone(character, x * side, z, HOOP.rim).zone };
      }).filter((spot) => free((shot) => !shot.style && flatDistance(shot, spot) < SAME_SPOT + 0.2)),
      ...Object.keys(RUN_UPS).filter((style) => free((shot) => shot.style === style)).map((style) => ({ style, side: mirror(), zone: style === 'floater' ? 'paint' : 'layup' })),
    ];
    // Likes the shots that they are good at, and hard ones more than easy ones.
    const taste = { layup: 0.35, paint: 0.6, mid: 0.9, three: 1.1, deep: 1 };
    const weights = options.map(({ zone }) => shotChance(character, zone, 'medium') ** 1.6 * (taste[zone] ?? 0.5));
    let pick = this.random() * weights.reduce((sum, weight) => sum + weight, 0);
    return options.find((_, i) => (pick -= weights[i]) <= 0) ?? { x: (this.random() - 0.5) * 16, z: -8 - this.random() * 6 };
  }

  play(player, dt) {
    const { court, random } = this;
    this.plan ??= { shot: this.choose(), step: 'walk', wait: 0.35 + random() * 0.5, time: 0, release: null };
    const { plan } = this;
    const { shot } = plan;
    plan.time += dt;
    if (plan.step === 'done') return stop(player);
    if (plan.step === 'shoot') {
      if (plan.release.update()) plan.step = 'done';
      return undefined;
    }
    player.lookAt = RIM;
    const run = shot.style && RUN_UPS[shot.style];
    const [x, z] = run ? [run.from[0] * shot.side, run.from[1]] : [shot.x, shot.z];
    if (plan.step === 'walk') {
      const there = goTo(player, x, z, { gear: plan.time > 1 ? 'sprint' : 'run', near: 0.25 });
      if (court.ball.holder !== player || player.action !== 'free' || (!there && plan.time < PATIENCE)) return undefined;
      plan.wait -= dt;
      if (plan.wait > 0) return undefined;
      plan.step = 'go';
    }
    if (run) {
      if (rimDistance(player.position, HOOP) > run.reach) {
        const [toX, toZ] = run.to ? [run.to[0] * shot.side, run.to[1]] : [RIM.x, RIM.z];
        goTo(player, toX, toZ, { gear: run.gear, near: 0.5 });
        return undefined;
      }
      if (!court.layIn(player, shot.style)) return undefined;
      stop(player);
    } else {
      stop(player);
      court.pressShoot(player);
      if (!player.isCharging) {
        this.plan = null; // not allowed from here: think of another one
        return undefined;
      }
    }
    plan.release = new Release(player, court, () => shotChance(player.character, player.charge.zone.zone, this.difficulty), random);
    plan.step = 'shoot';
    return undefined;
  }
}
