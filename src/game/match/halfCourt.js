// What 1 on 1 (duel.js) and 3 on 3 (threes.js) have in common: half a court,
// points, who has the ball, the computer players and the walk back to the start.
//   - 1 point inside the arc, 2 points outside
//   - whoever wins the ball back (rebound, steal) has to take it behind the
//     arc before they may shoot
// No fouls and no free throws. Plain JavaScript, so whole games run in the tests.
import { HOOPS } from '../court/courtConfig.js';
import { getGreenWindow, isThreePointer, LUCK } from '../modes/scoring.js';
import { DEFAULT_RULES } from '../play/Court.js';
import { guardedEase } from '../play/defence.js';
import { flatDistance, rimPoint } from '../play/space.js';
import { Attacker } from './attacker.js';
import { getDifficulty, goTo, stop } from './brain.js';
import { Defender } from './defender.js';

export const TOP = { x: 0, z: -8.9 };  // behind the arc, straight in front of the rim
const HALF_COURT = { minX: -11.6, maxX: 11.6, minZ: -21.4, maxZ: 1.5 };
const WALK_BACK = 3.6;     // seconds until everybody is simply put in their place
const CHECK = 0.65;        // ... and before the ball is in play
const DRIBBLING = 0.88;    // running with the ball is a bit slower than without
const NOTHING = { points: 0, makes: 0, attempts: 0, rebounds: 0, assists: 0, steals: 0, blocks: 0 };

export class HalfCourtGame {
  // players: you first, then everybody else (player.team 0 = yours, 1 = theirs).
  // call: something worth telling, watch: who the camera follows, demo: the
  // computer plays for you too.
  constructor({ court, players, difficulty = 'medium', random = Math.random, call = () => {}, onChange = () => {}, watch = () => {}, demo = false, goal = 11 }) {
    Object.assign(this, { court, players, difficulty, random, call, onChange, watch, demo, goal });
    [this.hoop] = HOOPS;
    this.rim = rimPoint(this.hoop);
    this.brains = new Map(players.map((player) => [player, { attack: new Attacker(player, this), defend: new Defender(player, this) }]));
    this.time = 0;           // seconds in this phase
    this.state = {
      phase: 'reset',        // 'reset' everybody to their places, 'check', 'live', 'scored' or 'whistle', 'over'
      ball: 0,               // the team that attacks
      mustClear: false,      // they have to go behind the arc first
      scores: [0, 0],
      stats: players.map(() => NOTHING),
      over: false,
      winner: null,
    };
  }

  set(patch) {
    if ('phase' in patch) {
      this.time = 0;
      this.court.dead = patch.phase !== 'live';
    }
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }

  // The statistics with something added for one player.
  counted(player, more, stats = this.state.stats) {
    const i = this.players.indexOf(player);
    return stats.map((line, k) => (k === i ? { ...line, ...Object.fromEntries(Object.entries(more).map(([what, count]) => [what, line[what] + count])) } : line));
  }

  // ---- who is who ------------------------------------------------------------------
  membersOf(team) {
    return this.players.filter((player) => player.team === team);
  }

  opponentsOf(player) {
    return this.membersOf(1 - player.team);
  }

  captainOf(team) {
    return this.players.find((player) => player.team === team);
  }

  // The first name of the captain.
  nameOf(team) {
    return this.captainOf(team).character.name.split(' ')[0];
  }

  isYours(player) {
    return player === this.court.me && !this.demo;
  }

  // How well a computer player plays. On Hard, only the others get better, not
  // your teammates.
  levelOf(player) {
    return player.team === 0 && !this.demo && this.difficulty === 'hard' ? 'medium' : this.difficulty;
  }

  // Nobody may grab at the ball of this player now.
  isProtected() {
    return false;
  }

  isBehindArc({ x, z }) {
    return isThreePointer(x, z, this.rim.z);
  }

  // ---- for court.rules ---------------------------------------------------------------
  rules() {
    return {
      ...DEFAULT_RULES,
      live: true,
      area: HALF_COURT,
      hoopFor: () => this.hoop,
      canPickUp: () => this.state.phase === 'live',
      greenWindow: (player, zone, ease = 1) => {
        const pressure = this.court.pressureOn(player);
        return { ...getGreenWindow(player.character, zone, { ease: ease * guardedEase(pressure) }), luck: LUCK * (1 - pressure) };
      },
      chanceToSteal: (thief, holder, chance) => chance * (this.isYours(thief) ? 1.1 : getDifficulty(this.levelOf(thief)).stealing),
      blockReach: (player) => (this.isYours(player) ? 0.42 : getDifficulty(this.levelOf(player)).block),
      allowShot: () => (this.state.mustClear ? 'Take the ball behind the three-point line first.' : null),
      onBallTaken: (player) => this.taken(player),
      onKnocked: (how, by) => this.knocked(how, by),
      onShotResolved: (shot) => this.decide(shot),
      onStep: (dt) => this.step(dt),
    };
  }

  start() {
    this.toPlaces(0, true);
    this.watch(this.court.me, true);
  }

  // ---- what happens ----------------------------------------------------------------
  taken(player) {
    const { ball, phase } = this.state;
    if (phase !== 'live') return;
    this.brains.get(player).attack.reset();
    if (player.team !== ball) this.set({ ball: player.team, mustClear: !this.isBehindArc(player.position) });
  }

  // how: 'steal', 'intercept' (a pass) or 'block'
  knocked(how, by) {
    const what = how === 'block' ? 'block' : 'steal';
    this.set({ stats: this.counted(by, { [`${what}s`]: 1 }) });
    const ours = by.team === 0;
    const sub = ours && how !== 'intercept' ? 'Go get the ball' : `by ${by.character.shortName}`;
    this.call({ kind: ours ? what : `their-${what}`, title: { steal: 'STEAL!', intercept: 'PASS STOLEN!', block: 'BLOCKED!' }[how], sub });
  }

  // Returns the points, for the effects.
  decide(shot) {
    const { player, made } = shot;
    const { team } = player;
    const points = made ? this.worth(shot) : 0;
    const stats = this.counted(player, { attempts: 1, makes: Number(made), points });
    if (!made) {
      this.set({ stats });
      return 0;
    }
    const scores = this.state.scores.map((score, i) => (i === team ? score + points : score));
    const won = this.isWon(team, scores);
    this.set({ stats, scores, ...(won ? { phase: 'over', over: true, winner: team } : this.afterBasket(team)) });
    if (team === 1) this.call({ kind: 'their-point', title: `+${points}`, sub: player.character.name });
    return points;
  }

  worth({ three }) {
    return three ? 2 : 1;
  }

  isWon(team, scores) {
    return scores[team] >= this.goal;
  }

  // ---- back to the start ---------------------------------------------------------------
  // Everybody goes to their place, and `team` gets the ball.
  toPlaces(team, atOnce = false) {
    this.starter = this.captainOf(team);
    this.places = this.placesFor(team);
    this.brains.forEach((brain) => Object.values(brain).forEach((part) => part.reset()));
    this.set({ phase: 'reset', ball: team, mustClear: false });
    if (atOnce) this.putInPlace();
    else if (this.court.ball.holder !== this.starter) this.court.ball.passTo(this.starter, 0.1);
  }

  putInPlace() {
    for (const [player, { x, z }] of this.places) {
      if (player.action !== 'free') player.reset();
      player.place(x, z, player === this.starter ? this.rim : TOP);
    }
    this.court.ball.setState('held', this.starter);
    this.set({ phase: 'check' });
  }

  walkToPlaces() {
    let there = this.court.ball.holder === this.starter;
    for (const [player, { x, z }] of this.places) {
      player.guarding = null;
      player.lookAt = player === this.starter ? this.rim : this.starter.position;
      if (player.action === 'free' && !goTo(player, x, z, { gear: 'sprint', near: 0.3 })) there = false;
    }
    if (there) this.set({ phase: 'check' });
    else if (this.time > WALK_BACK) this.putInPlace();
  }

  // ---- every step ---------------------------------------------------------------------
  step(dt) {
    const { state, players, court } = this;
    if (court.locked && !state.over) return players.forEach(stop);
    this.time += dt;
    if (state.phase === 'live') return this.play(dt);
    if (state.phase === 'reset') return this.walkToPlaces();
    players.forEach(stop);
    if (state.phase === 'check') {
      players.forEach((player) => { player.guarding = player.team === state.ball ? null : this.starter.position; });
      if (this.time > CHECK) this.set({ phase: 'live' });
    } else if (!state.over) this.wait();
    return undefined;
  }

  play(dt) {
    const { ball } = this.court;
    const holder = ball.holder ?? ball.receiver;
    if (this.state.mustClear && ball.holder && this.isBehindArc(ball.holder.position)) this.set({ mustClear: false });
    for (const player of this.players) {
      if (this.isYours(player)) {
        // Close to the ball you go down into the stance by yourself.
        const close = holder && holder.team !== player.team && flatDistance(holder.position, player.position) < 6;
        player.guarding = close ? holder.position : null;
        player.pace = holder === player ? DRIBBLING : 1;
      } else if (holder === player) {
        player.guarding = null;
        player.pace = DRIBBLING * (0.5 + 0.5 * getDifficulty(this.levelOf(player)).pace);
        this.brains.get(player).attack.update(dt);
      } else this.withoutBall(dt, player, holder);
    }
  }

  // How much time an attacker still wants to take: 1 a lot, 0 none.
  patience(secondsWithBall) {
    return Math.max(0, 1 - secondsWithBall / 5);
  }

  // How computer players attack. careful: how much better a shot has to be while
  // there is a lot of time, dribbling: how much they like to run around with the
  // ball, luck: how often they do something else than what looks best. skill: see
  // DIFFICULTIES in brain.js.
  get style() {
    return { careful: 0.25, dribbling: 0.35, luck: 0.3, skill: 'inPlay' };
  }

  // ---- for the screen -------------------------------------------------------------------
  get isLive() {
    return true;
  }

  get isYourTurn() {
    return this.state.ball === 0;
  }

  get task() {
    const { over, winner, phase, ball, mustClear } = this.state;
    if (over) return winner === 0 ? 'You win!' : `${this.nameOf(1)} wins`;
    if (phase !== 'live') return ball === 0 ? 'Your ball' : `${this.nameOf(1)}'s ball`;
    if (!this.court.ball.holder && !this.court.ball.receiver) return 'Get the ball!';
    if (mustClear) return ball === 0 ? 'Take it behind the line' : 'Get in front of them';
    return ball === 0 ? 'Attack!' : 'Defend!';
  }

  pointsOf(zone) {
    return this.worth(zone) === 2 ? '2 PTS' : '1 PT';
  }

  // One entry for each team, yours first.
  sides() {
    const { scores, stats, ball, over } = this.state;
    return [0, 1].map((team) => {
      const lines = this.players.flatMap((player, i) => (player.team === team ? [{ character: player.character, ...stats[i] }] : []));
      return { character: lines[0].character, lines, score: scores[team], result: scores[team], active: !over && ball === team };
    });
  }
}
