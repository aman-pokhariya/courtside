// 3 on 3 on half a court, by the rules of the official 3x3 game ("street" in the
// menu; nba.js has the other ones):
//   - first to 21, or ahead after 10 minutes. A tie goes on until somebody has
//     made 2 more points
//   - 12 seconds to shoot
//   - after a basket the other team starts at once with the ball under the rim
//     and has to take it behind the arc
// There is a shorter game to 11 too. You always play whoever has the ball.
import { getLength, minutes } from '../modes/modes.js';
import { withoutDunk } from '../modes/scoring.js';
import { passRisk } from '../play/defence.js';
import { clamp, flatDistance } from '../play/space.js';
import { getDifficulty, goTo, shotChance, stop } from './brain.js';
import { goForBall, waitForRebound } from './defender.js';
import { HalfCourtGame, TOP } from './halfCourt.js';
import { Support } from './support.js';
import { TeamDefence } from './teamDefence.js';

const WHISTLE = 1.4;        // seconds until everybody walks back
const WING = { x: 7.3, z: -12.4 };
const UNDER_THE_RIM = 2.2;  // metres: nobody may steal there after a basket
const ASSIST_SECONDS = 4;

export class ThreesGame extends HalfCourtGame {
  constructor({ length = 'official', rules = 'street', ...options }) {
    const { goal = Infinity, seconds } = getLength(rules, length);
    super({ goal, ...options });
    this.brains.forEach((brain, player) => { brain.support = new Support(player, this); });
    this.defences = [0, 1].map((team) => new TeamDefence(this, team));
    this.left = seconds;
    this.shotLeft = this.shotSeconds;
    this.next = null;             // who gets the ball after a basket
    this.missed = false;          // the last shot didn't go in: whoever gets the ball has a rebound
    this.lastPass = null;         // { from, to, time }
    this.before = null;           // the score when overtime began
    this.state = { ...this.state, clock: Math.ceil(this.left), shotClock: this.shotSeconds, overtime: false };
  }

  // The time a team has to shoot
  get shotSeconds() {
    return 12;
  }

  rules() {
    return {
      ...super.rules(),
      canPickUp: (player) => this.state.phase === 'live' && (!this.next || this.next === player),
      ballGoesTo: (made) => (made ? this.next : null),
      chanceToSteal: (thief, holder, chance) => (this.isProtected(holder) ? 0 : chance * (this.isYours(thief) ? 1.1 : getDifficulty(this.levelOf(thief)).stealing)),
      chanceToIntercept: (player, chance) => chance * (this.isYours(player) ? 1.2 : 0.55 + 0.6 * getDifficulty(this.levelOf(player)).stealing),
      passTarget: () => this.court.aimed?.to ?? null,
      switchPlayer: () => this.switchPlayer(),
      onPass: (from, to) => {
        this.lastPass = { from, to, time: this.time };
        this.brains.get(from).support.hasPassed();
      },
    };
  }

  isProtected(holder) {
    if (this.state.phase !== 'live') return true; // somebody grabbed just before the whistle
    return this.restarted && flatDistance(holder.position, this.rim) < UNDER_THE_RIM;
  }

  // ---- places ---------------------------------------------------------------------
  placesFor(team) {
    const attackers = this.membersOf(team);
    const [captain, ...wings] = attackers;
    wings.sort((a, b) => a.position.x - b.position.x);
    const places = new Map([[captain, TOP], [wings[0], { x: -WING.x, z: WING.z }], [wings[1], WING]]);
    // Everybody else in front of one of them.
    const guards = this.membersOf(1 - team);
    guards.forEach((guard, i) => {
      const { x, z } = places.get(attackers[i]);
      const share = 1.7 / flatDistance({ x, z }, this.rim);
      places.set(guard, { x: x + (this.rim.x - x) * share, z: z + (this.rim.z - z) * share });
    });
    return places;
  }

  toPlaces(team, atOnce = false) {
    this.defences.forEach((defence) => defence.reset());
    this.next = this.lastPass = null;
    this.missed = this.restarted = false;
    this.shotLeft = this.shotSeconds;
    super.toPlaces(team, atOnce);
    this.set({ shotClock: Math.ceil(this.shotLeft) });
    if (team === 0 && !this.demo) this.court.control(this.starter);
  }

  wait() {
    if (this.time > WHISTLE) this.toPlaces(this.state.ball);
  }

  // ---- what happens ----------------------------------------------------------------
  afterBasket(team) {
    this.shotLeft = this.shotSeconds;
    // The closest one of the other team takes the ball, right under the rim.
    const { position } = this.court.ball;
    [this.next] = this.membersOf(1 - team).sort((a, b) => flatDistance(a.position, position) - flatDistance(b.position, position));
    this.defences.forEach((defence) => defence.reset());
    this.brains.forEach(({ support }) => support.reset());
    return { ball: 1 - team, mustClear: true, shotClock: this.shotSeconds };
  }

  decide(shot) {
    const { lastPass } = this;
    const points = super.decide(shot);
    if (points && lastPass?.to === shot.player && this.time - lastPass.time < ASSIST_SECONDS) this.set({ stats: this.counted(lastPass.from, { assists: 1 }) });
    this.missed = !shot.made;
    this.lastPass = null;
    return points;
  }

  taken(player) {
    if (this.state.phase !== 'live') return;
    const rebound = this.missed;
    this.restarted = this.next === player;
    this.missed = false;
    this.next = null;
    if (rebound || player.team !== this.state.ball) this.shotLeft = this.shotSeconds;
    if (this.lastPass?.to !== player) this.lastPass = null;
    super.taken(player);
    if (rebound) this.set({ stats: this.counted(player, { rebounds: 1 }) });
  }

  // Ahead after a basket of theirs: 21 points, or 2 in overtime. Or the time was
  // up while the ball was in the air.
  isWon(team, scores) {
    if (this.state.overtime) return scores[team] - this.before[team] >= 2;
    return scores[team] >= this.goal || (this.left <= 0 && scores[team] > scores[1 - team]);
  }

  // ---- the clocks -------------------------------------------------------------------
  // Has the ball left the hands, or is it too late to stop it?
  get isInTheAir() {
    const { ball } = this.court;
    const { holder } = ball;
    return Boolean(ball.shot) || holder?.action === 'shooting' || holder?.action === 'dunking' || (holder?.action === 'layup' && !holder.isCharging);
  }

  runClocks(dt) {
    const { court: { ball }, state } = this;
    if (!state.overtime) this.left = Math.max(0, this.left - dt);
    if (ball.holder || ball.receiver) this.shotLeft = Math.max(0, this.shotLeft - dt);
    const shown = { clock: Math.ceil(this.left), shotClock: Math.ceil(this.shotLeft) };
    if (shown.clock !== state.clock || shown.shotClock !== state.shotClock) this.set(shown);
    if (this.isInTheAir) return;
    if (this.left <= 0 && !state.overtime) this.timeIsUp();
    else if (this.shotLeft <= 0) this.tooLate();
  }

  timeIsUp() {
    const [ours, theirs] = this.state.scores;
    if (ours !== theirs) {
      this.set({ phase: 'over', over: true, winner: ours > theirs ? 0 : 1 });
      return;
    }
    this.before = this.state.scores;
    this.players.forEach((player) => this.court.cancelShoot(player));
    this.call({ kind: 'clock', title: 'OVERTIME', sub: 'The first team to make 2 points wins' });
    this.set({ phase: 'whistle', overtime: true, ball: 1, mustClear: false });
  }

  tooLate() {
    const team = this.state.ball;
    this.membersOf(team).forEach((player) => this.court.cancelShoot(player));
    this.call({ kind: 'clock', title: 'SHOT CLOCK', sub: `${this.shotSeconds} seconds are over: ${team === 0 ? 'their' : 'your'} ball` });
    this.set({ phase: 'whistle', ball: 1 - team, mustClear: false });
  }

  // ---- every step ---------------------------------------------------------------------
  play(dt) {
    this.runClocks(dt);
    if (this.state.phase !== 'live') return;
    const { court, defences } = this;
    const { ball } = court;
    const keeper = ball.holder ?? ball.receiver ?? this.next;
    if (!this.demo && keeper?.team === 0 && keeper !== court.me && keeper !== this.next) court.control(keeper);
    this.aim();
    if (this.restarted && ball.holder && !this.isProtected(ball.holder)) this.restarted = false;
    if (keeper) defences[1 - keeper.team].update(dt, keeper);
    // Who is how close to the rim (a shot is in the air) or to the loose ball.
    const goal = ball.shot ? this.rim : ball.position;
    this.order = this.players.map((player) => ({ player, distance: flatDistance(player.position, goal) })).sort((a, b) => a.distance - b.distance).map(({ player }) => player);
    super.play(dt);
  }

  // A computer player who doesn't have the ball.
  withoutBall(dt, player, holder) {
    const brain = this.brains.get(player);
    const { ball } = this.court;
    const keeper = holder ?? this.next;
    if (keeper === player) goForBall(player, this);
    else if (keeper?.team === player.team) brain.support.update(dt, keeper);
    else if (keeper) {
      const defence = this.defences[player.team];
      const man = defence.men.get(player);
      if (!man) stop(player);
      else if (man === keeper || defence.helper === player) brain.defend.update(dt, keeper);
      else brain.defend.cover(dt, man, keeper);
    } else {
      // Two of each team go for the ball, the third one stays back.
      const team = this.order.filter((other) => other.team === player.team);
      if (team.indexOf(player) === 2) this.stayBack(player);
      else if (ball.shot) waitForRebound(player, this, this.order.indexOf(player) * 0.8);
      else goForBall(player, this);
    }
  }

  stayBack(player) {
    if (player.action !== 'free') return stop(player);
    const attacks = player.team === this.state.ball;
    player.guarding = null;
    player.lookAt = this.court.ball.position;
    return goTo(player, clamp(player.position.x, -4, 4), attacks ? TOP.z : TOP.z - 3, { near: 0.6 });
  }

  // ---- passing -------------------------------------------------------------------------
  matesOf(player) {
    return this.players.filter((other) => other.team === player.team && other !== player && !other.move);
  }

  // Points that a shot of this player is worth from where they are.
  worthOf(player) {
    const { court } = this;
    const zone = court.isGuarded(player) ? withoutDunk(court.zoneOf(player)) : court.zoneOf(player);
    // The defender gets a bit closer while the ball is on its way.
    return this.valueOf(zone) * shotChance(player.character, zone.zone, this.levelOf(player), Math.min(1, court.pressureOn(player) + 0.12), this.style.skill);
  }

  // The best pass of a computer player: { to, value } or null.
  bestPass(player) {
    if (this.shotLeft < 1.6) return null;
    const opponents = this.opponentsOf(player);
    let best = null;
    for (const to of this.matesOf(player)) {
      const risk = passRisk(player.position, to.position, opponents);
      const value = (this.worthOf(to) + 0.1 - 0.25 * this.patience()) * (1 - risk);
      if (!best || value > best.value) best = { to, value };
    }
    return best;
  }

  // After a rebound: somebody who stands free behind the arc.
  wayOut(player) {
    if (this.brains.get(player).attack.held < 0.35) return null;
    const opponents = this.opponentsOf(player);
    return this.matesOf(player).find((mate) => this.isBehindArc(mate.position) && passRisk(player.position, mate.position, opponents) < 0.25) ?? null;
  }

  // Who your pass goes to: the teammate in the direction you push, else whoever
  // has the best shot. A ring on the floor shows it (court/TeamMarks.jsx).
  aim() {
    const { court } = this;
    const { me, ball, aimed } = court;
    if (this.demo || ball.holder !== me) {
      court.aimed = null;
      return;
    }
    const { wish, position } = me;
    const push = Math.hypot(wish.x, wish.z);
    const opponents = this.opponentsOf(me);
    let best = null;
    for (const to of this.matesOf(me)) {
      const risk = passRisk(position, to.position, opponents);
      const [dx, dz] = [to.position.x - position.x, to.position.z - position.z];
      const ahead = push > 0.3 ? (wish.x * dx + wish.z * dz) / (push * (Math.hypot(dx, dz) || 1)) : 0;
      const value = ahead * 1.2 + this.worthOf(to) * (1 - risk) * (push > 0.3 ? 0.35 : 1) + (aimed?.to === to ? 0.15 : 0);
      if (!best || value > best.value) best = { to, value, risk };
    }
    court.aimed = best;
  }

  // Defence: take over the teammate who is closest to the ball.
  switchPlayer() {
    const { court } = this;
    const { ball, me } = court;
    const keeper = ball.holder ?? ball.receiver;
    if (this.demo || this.state.phase !== 'live' || keeper?.team === 0) return;
    const { position } = keeper ?? ball;
    const [closest] = this.membersOf(0).filter((player) => player !== me).sort((a, b) => flatDistance(a.position, position) - flatDistance(b.position, position));
    court.control(closest);
  }

  // ---- for the computer players ------------------------------------------------------------
  patience() {
    return clamp((this.shotLeft - 3) / 7, 0, 1);
  }

  // With two teammates there is always somebody to pass to.
  get style() {
    return { careful: 0.5, dribbling: 0.16, luck: 0.3, skill: 'inTeam' };
  }

  hurries() {
    return this.shotLeft < 1.4;
  }

  // ---- for the screen -------------------------------------------------------------------------
  nameOf(team) {
    return team === 0 ? super.nameOf(0) : `${super.nameOf(1)}'s team`;
  }

  get task() {
    const { over, winner, phase, ball } = this.state;
    if (over) return winner === 0 ? 'Your team wins!' : `${this.nameOf(1)} wins`;
    if (phase !== 'live') return ball === 0 ? 'Your ball' : 'Their ball';
    if (this.next) return this.next.team === 0 ? 'Your ball' : 'Their ball';
    return super.task;
  }

  clock() {
    const { clock, shotClock, overtime } = this.state;
    return { top: overtime ? '' : minutes(clock), main: String(shotClock), label: 'SHOT CLOCK' };
  }

  board() {
    const [ours, theirs] = [0, 1].map((team) => this.captainOf(team).character);
    const { scores, overtime } = this.state;
    return { leftLabel: `TEAM ${ours.shortName}`, leftValue: scores[0], rightLabel: `TEAM ${theirs.shortName}`, rightValue: scores[1], center: 'VS', accent: ours.accent, line1: '3 AGAINST 3', line2: overtime ? 'OVERTIME' : `FIRST TO ${this.goal}` };
  }
}
