// 3 on 3 by the rules of the NBA, as far as they fit on half a court:
//   - baskets count 2, or 3 from behind the arc, and a free throw 1
//   - four quarters, 24 seconds to shoot (14 after an offensive rebound off the
//     rim), overtime after a tie. The clock stands while the ball is not in play
//   - a foul is: hitting the arm instead of the ball, and running or jumping into
//     somebody who shoots. On a shot it gives 2 or 3 free throws, or 1 more if the
//     ball goes in. Otherwise the team keeps the ball, and from the second foul in
//     the last two minutes of a quarter (or the fifth in a quarter) there are 2
//     free throws too
//   - running over a defender who stands still is a foul of the attacker
//   - the ball is lost by stepping over a line, being the last to touch it before
//     it goes out, 3 seconds in the paint, or after 24 seconds
//   - touching a shot on its way down into the basket: goaltending, it counts
// Half a court stands for both ends: whoever wins the ball back takes it behind
// the arc first. Travelling and double dribble can't happen (the game dribbles),
// and there are no substitutes, timeouts and jump balls.
// https://official.nba.com/rulebook/
import { LINES } from '../court/courtConfig.js';
import { getLength, minutes } from '../modes/modes.js';
import { clamp, flatDistance } from '../play/space.js';
import { Release, stop } from './brain.js';
import { waitForRebound } from './defender.js';
import { ThreesGame } from './threes.js';

const AFTER_REBOUND = 14;    // seconds to shoot, also after a foul of the others
const FREE_FOULS = 4;        // per team and quarter ...
const FREE_FOULS_OVERTIME = 3;
const LATE = 120;            // ... and one in the last two minutes
const OUT_AFTER = 6;         // fouls of one player
const HARDER = 0.6;          // the green of a layup after a foul
const PAINT_SECONDS = 3;
const FREE_THROW_SECONDS = 10;
const WHISTLE = 1.7;
const BREAK = 2.8;           // between two quarters
// Running into somebody who shoots
const INTO_SHOOTER = 4;      // m/s
const JUMPS_INTO = 1.8;
const BRAKE = 0.9;           // metres: computer players stop this far in front of them ...
const CARELESS = { easy: 0.18, medium: 0.12, hard: 0.08 }; // ... but not always
// Running over somebody who stands there
const CHARGE = 5.5;          // m/s
const STANDS = 0.6;          // seconds that the defender has to stand still before that
const HEAD_ON = 0.9;         // 1 = straight into them, 0 = just past
const NO_CHARGE = 2;         // metres round the rim where that doesn't count
const EDGE = 0.45;           // metres that computer players keep from a line
const CAUTION = 2;           // they grab half as often: a hit on the arm is a foul
const CAREFUL_BLOCK = 0.85;  // ... and don't go all in for a block

const isOut = ({ x, z }) => Math.abs(x) > LINES.side || z < -LINES.base || z > 0;
const inPaint = ({ x, z }) => Math.abs(x) < LINES.paint && z < -LINES.freeThrow && z > -LINES.base;
const inTheAir = ({ action, isInTheAir }) => isInTheAir || action === 'layup' || action === 'dunking';
// The kind of call (state/events.js): good or bad news for you?
const against = (team) => (team === 0 ? 'their-whistle' : 'whistle');

export class NbaGame extends ThreesGame {
  constructor({ first = 0, length = 'official', ...options }) {
    super({ ...options, length, rules: 'nba' });
    this.first = first;           // the team that starts the game
    this.length = getLength('nba', length); // { seconds of a quarter, overtime }
    this.line = null;             // free throws: { shooter, left, of, keeps, stage, wait, release }
    this.hit = null;              // fouled while shooting: { on }. The shot goes on.
    this.keep = null;             // seconds to shoot that the team keeps after a whistle
    this.late = [0, 0];           // team fouls in the last two minutes
    this.touched = null;          // the last player who touched the ball
    this.offTheRim = false;       // the last shot
    this.comesIn = false;         // the ball is on its way in from behind the line
    this.inPaint = new Map();     // attacker -> seconds
    this.still = new Map();       // player -> seconds that they have been standing
    this.minds = new Map();       // defender -> { shooter, careless }
    this.calm = 0;                // seconds until the next contact is looked at
    this.state = { ...this.state, quarter: 1, fouls: [0, 0], bonus: [false, false] };
  }

  get shotSeconds() {
    return 24;
  }

  rules() {
    const rules = super.rules();
    return {
      ...rules,
      // After a foul on a shot nobody can take the ball any more.
      chanceToSteal: (thief, holder, chance) => (this.hit ? 0 : rules.chanceToSteal(thief, holder, chance)),
      blockReach: (player) => rules.blockReach(player) * (this.isYours(player) ? 1 : CAREFUL_BLOCK),
      onMissedReach: (thief, holder, how) => { if (how === 'body') this.foul(thief, holder); },
      onContact: (runner, other, speed) => this.contact(runner, other, speed),
      onGoaltending: (player, shot) => this.call({ kind: 'whistle', title: player.team === shot.player.team ? 'OFF THE RIM!' : 'GOALTENDING', sub: 'On its way down: the basket counts' }),
    };
  }

  isInside({ x, z }) {
    return !isOut({ x: Math.abs(x) + EDGE, z: z + (z < -10 ? -EDGE : EDGE) });
  }

  get canPush() {
    return false;
  }

  get caution() {
    return CAUTION;
  }

  worth({ zone, three }) {
    return zone === 'free' ? 1 : three ? 3 : 2;
  }

  valueOf({ three }) {
    return three ? 1.5 : 1;
  }

  // ---- the ball changes hands ------------------------------------------------------
  toPlaces(team, atOnce = false) {
    const { keep } = this;
    super.toPlaces(team, atOnce);
    if (keep !== null) {
      this.shotLeft = keep;
      this.set({ shotClock: Math.ceil(keep) });
    }
    this.keep = this.line = this.hit = this.court.atLine = null;
    this.touched = this.starter;
    this.comesIn = false;
    this.inPaint.clear();
  }

  taken(player) {
    if (this.state.phase !== 'live') return;
    const { shotLeft, missed } = this;
    const same = player.team === this.state.ball;
    super.taken(player);
    if (same) this.shotLeft = missed && this.offTheRim ? AFTER_REBOUND : missed ? shotLeft : this.shotLeft;
    else this.inPaint.clear();
    this.touched = player;
    this.comesIn = this.restarted;
  }

  knocked(how, by) {
    this.touched = by;
    super.knocked(how, by);
  }

  // The whistle: a team loses the ball.
  loses(team, title, sub = team === 0 ? 'Their ball' : 'Your ball') {
    this.players.forEach((player) => this.court.cancelShoot(player));
    this.call({ kind: against(team), title, sub });
    this.set({ phase: 'whistle', ball: 1 - team, mustClear: false });
  }

  // ---- fouls ---------------------------------------------------------------------------
  foulsOf(player) {
    return this.state.stats[this.players.indexOf(player)].fouls;
  }

  // Would the next foul of a team give free throws?
  isInBonus(team) {
    const { fouls, quarter } = this.state;
    return fouls[team] >= (quarter > 4 ? FREE_FOULS_OVERTIME : FREE_FOULS) || (this.left <= LATE && this.late[team] >= 1);
  }

  // `by` hits `on` instead of the ball, or runs into them.
  foul(by, on) {
    const { court, state } = this;
    if (state.phase !== 'live' || this.hit) return;
    const isShot = court.isShooting(on);
    const bonus = this.isInBonus(by.team);
    if (this.left <= LATE) this.late[by.team] += 1;
    this.set({ stats: this.counted(by, { fouls: 1 }), fouls: state.fouls.map((count, team) => count + Number(team === by.team)) });
    this.set({ bonus: [0, 1].map((team) => this.isInBonus(team)) });
    // Nobody can come in for a player with six fouls: they stay, and it costs one more.
    const extra = this.foulsOf(by) >= OUT_AFTER ? 1 : 0;
    const kind = against(by.team);
    const who = `${by.character.shortName}, foul ${this.foulsOf(by)}`;
    if (isShot && on.action !== 'charging') {
      this.hit = { on, extra, time: 0 };
      if (on.isCharging) on.charge.ease *= HARDER;
      this.call({ kind, title: 'FOUL ON THE SHOT', sub: who });
    } else if (isShot) {
      const count = this.worth(on.charge.zone);
      this.call({ kind, title: `FOUL! ${count} FREE THROWS`, sub: who });
      this.freeThrows(on, count + extra);
    } else if (bonus) {
      this.call({ kind, title: 'FOUL! 2 FREE THROWS', sub: `${who}. Too many team fouls` });
      this.freeThrows(on, 2 + extra);
    } else {
      this.keep = Math.max(AFTER_REBOUND, this.shotLeft);
      if (extra) this.freeThrows(on, 1, { keeps: true });
      this.call({ kind, title: 'FOUL!', sub: `${who}. ${on.team === 0 ? 'Your' : 'Their'} ball` });
      if (!extra) this.set({ phase: 'whistle', ball: on.team, mustClear: false });
      this.players.forEach((player) => court.cancelShoot(player));
    }
  }

  // The attacker runs over somebody who stood there first. Not a team foul.
  charge(by) {
    this.set({ stats: this.counted(by, { fouls: 1 }) });
    this.loses(by.team, 'CHARGING!', `${by.character.shortName} ran into a defender: ${by.team === 0 ? 'their' : 'your'} ball`);
  }

  // speed: how fast `runner` runs into `other`
  contact(runner, other, speed) {
    const { court, state } = this;
    if (state.phase !== 'live' || this.hit || this.calm > 0) return;
    if (other.team === state.ball && court.isShooting(other)) {
      if (speed < (runner.action === 'jumping' ? JUMPS_INTO : INTO_SHOOTER)) return;
      this.calm = 0.8;
      this.foul(runner, other);
    } else if (court.ball.holder === runner && runner.action === 'free' && speed > CHARGE && speed > runner.speed * HEAD_ON && (this.still.get(other) ?? 0) > STANDS && flatDistance(other.position, this.rim) > NO_CHARGE) this.charge(runner);
  }

  // Computer players brake in front of somebody who shoots.
  careful(player) {
    const { court, minds } = this;
    const { position, velocity, wish } = player;
    const shooter = this.opponentsOf(player).find((other) => court.isShooting(other));
    if (!shooter) {
      minds.delete(player);
      return;
    }
    if (minds.get(player)?.shooter !== shooter) minds.set(player, { shooter, careless: this.random() < CARELESS[this.levelOf(player)] });
    if (minds.get(player).careless) return;
    const distance = flatDistance(position, shooter.position) || 1;
    const [x, z] = [(shooter.position.x - position.x) / distance, (shooter.position.z - position.z) / distance];
    if (distance > BRAKE + Math.max(0, velocity.x * x + velocity.z * z) / 11) return;
    const toward = wish.x * x + wish.z * z;
    if (toward <= 0) return;
    wish.x -= x * toward;
    wish.z -= z * toward;
  }

  // ---- free throws ------------------------------------------------------------------------
  // keeps: afterwards the same team has the ball
  freeThrows(shooter, count, { keeps = false } = {}) {
    const { court, brains, defences } = this;
    this.line = { shooter, left: count, of: count, keeps, stage: 'walk', wait: 0, release: null };
    this.hit = this.next = this.lastPass = null;
    this.missed = this.restarted = this.comesIn = false;
    this.starter = shooter;
    this.places = this.linePlaces(shooter);
    this.players.forEach((player) => court.cancelShoot(player));
    brains.forEach((brain) => Object.values(brain).forEach((part) => part.reset()));
    defences.forEach((defence) => defence.reset());
    this.set({ phase: 'line', ball: shooter.team, mustClear: false });
    if (shooter.team === 0 && !this.demo) court.control(shooter);
    if (court.ball.holder !== shooter) court.ball.passTo(shooter, 0.5);
  }

  // The shooter at the line, everybody else beside the paint: the defenders have
  // the places next to the basket.
  linePlaces(shooter) {
    const x = LINES.paint + 0.45;
    const places = new Map([[shooter, { x: 0, z: 0.32 - LINES.freeThrow }]]);
    const line = (players, spots) => players.forEach((player, i) => places.set(player, { x: spots[i][0], z: spots[i][1] }));
    line(this.membersOf(1 - shooter.team), [[-x, -17.9], [x, -17.9], [x, -15.3]]);
    line(this.membersOf(shooter.team).filter((player) => player !== shooter), [[-x, -16.6], [x, -16.6]]);
    return places;
  }

  atTheLine(dt) {
    const { court, line, players } = this;
    const { shooter } = line;
    if (line.stage === 'walk') {
      if (!this.walkToPlaces()) return;
      court.dead = false;
      court.atLine = shooter;
      Object.assign(line, { stage: 'shoot', wait: 0, pause: 0.8 + this.random() * 0.6 });
    }
    players.forEach((player) => {
      if (line.stage !== 'rebound') stop(player);
      else if (!this.isYours(player) && player !== shooter) waitForRebound(player, this, players.indexOf(player) * 0.2);
    });
    if (line.stage !== 'shoot') return;
    line.wait += dt;
    if (court.ball.state === 'flight') {
      // Now everybody may go for the rebound of the last one.
      const isLast = line.left === 1 && !line.keeps;
      line.stage = isLast ? 'rebound' : 'flight';
      if (isLast) court.atLine = null;
    } else if (this.isYours(shooter)) {
      const waited = line.wait;
      if (waited > FREE_THROW_SECONDS / 2 && waited - dt <= FREE_THROW_SECONDS / 2) court.say('Shoot! 5 seconds left');
      if (waited > FREE_THROW_SECONDS && !court.isShooting(shooter)) {
        this.call({ kind: against(0), title: 'TOO LATE', sub: `${FREE_THROW_SECONDS} seconds for a free throw` });
        this.shotAtLine(false);
      }
    } else if (shooter.isCharging) {
      line.release ??= new Release(shooter, court, () => shooter.character.stats.ft / 100, this.random);
      if (line.release.update()) line.release = null;
    } else if (shooter.action === 'free' && line.wait > line.pause) court.pressShoot(shooter);
  }

  // One free throw is decided.
  shotAtLine(made) {
    const { court, line, state } = this;
    const { shooter } = line;
    const { team } = shooter;
    line.left -= 1;
    this.set({
      stats: this.counted(shooter, { freeThrows: 1, freeMakes: Number(made), points: Number(made) }),
      scores: state.scores.map((score, i) => score + Number(made && i === team)),
    });
    if (line.left > 0) {
      Object.assign(line, { stage: 'walk', wait: 0 });
      this.time = 0;
      if (court.ball.holder !== shooter) court.ball.passTo(shooter, 0.6);
      return;
    }
    this.line = court.atLine = null;
    this.offTheRim = true;
    this.touched = shooter;
    if (line.keeps) this.set({ phase: 'whistle' });
    else if (made || court.ball.holder === shooter) {
      this.set({ phase: 'live', ...this.afterBasket(team) });
      if (court.ball.holder === shooter) court.ball.passTo(this.next, 0.1); // too late: it never left the hands
    } else {
      this.missed = true;
      this.shotLeft = this.shotSeconds;
      this.set({ phase: 'live' });
    }
  }

  // ---- a shot is decided ---------------------------------------------------------------------
  decide(shot) {
    const { player, made, zone, three } = shot;
    if (zone === 'free') {
      if (this.line) this.shotAtLine(made);
      return Number(made);
    }
    const { hit } = this;
    this.hit = null;
    this.offTheRim = shot.outcome === 'rim-out' && !shot.blocked;
    if (!shot.blocked) this.touched = player;
    const points = super.decide(shot);
    if (hit?.on !== player || this.state.over) return points;
    if (made) this.call({ kind: against(1 - player.team), title: 'AND ONE!', sub: `${player.character.shortName} gets a free throw too` });
    else this.set({ stats: this.counted(player, { attempts: -1 }) });
    this.freeThrows(player, (made ? 1 : three ? 3 : 2) + hit.extra);
    return points;
  }

  isWon(team, scores) {
    return this.state.quarter >= 4 && this.left <= 0 && scores[team] > scores[1 - team];
  }

  // ---- the clocks -------------------------------------------------------------------------------
  // After a basket near the end of a quarter it stands until somebody has the ball.
  get clockStands() {
    return Boolean(this.next) && this.left <= (this.state.quarter < 4 ? 60 : LATE);
  }

  runClocks(dt) {
    const { court: { ball }, state } = this;
    if (!this.clockStands) this.left = Math.max(0, this.left - dt);
    if (ball.holder || ball.receiver) this.shotLeft = Math.max(0, this.shotLeft - dt);
    // It is dark when the quarter ends sooner.
    const shown = { clock: Math.ceil(this.left), shotClock: this.shotLeft > this.left ? null : Math.ceil(this.shotLeft) };
    if (shown.clock !== state.clock || shown.shotClock !== state.shotClock) this.set(shown);
    if (this.isInTheAir || this.hit) return;
    if (this.left <= 0) this.timeIsUp();
    else if (this.shotLeft <= 0) this.tooLate();
  }

  // Whoever had the first ball also starts the last quarter, the others start the
  // second and the third one. In overtime they take turns.
  startsQuarter(quarter) {
    return quarter === 1 || quarter === 4 || (quarter > 4 && quarter % 2 === 0) ? this.first : 1 - this.first;
  }

  timeIsUp() {
    const { quarter, scores: [ours, theirs] } = this.state;
    if (quarter >= 4 && ours !== theirs) {
      this.set({ phase: 'over', over: true, winner: ours > theirs ? 0 : 1 });
      return;
    }
    const next = quarter + 1;
    this.call({ kind: 'clock', title: next > 4 ? 'OVERTIME' : `END OF QUARTER ${quarter}`, sub: `${ours} : ${theirs}` });
    this.players.forEach((player) => this.court.cancelShoot(player));
    this.left = next > 4 ? this.length.overtime : this.length.seconds;
    this.late = [0, 0];
    this.hit = null;
    this.set({
      phase: 'whistle', quarter: next, overtime: next > 4, clock: this.left, fouls: [0, 0], ball: this.startsQuarter(next), mustClear: false,
    });
    this.set({ bonus: [0, 1].map((team) => this.isInBonus(team)) });
    this.pause = BREAK;
  }

  wait() {
    if (this.time <= (this.pause ?? WHISTLE)) return;
    this.pause = null;
    this.toPlaces(this.state.ball);
  }

  // ---- every step ----------------------------------------------------------------------------------
  step(dt) {
    if (this.state.phase !== 'line' || this.court.locked) return super.step(dt);
    this.time += dt;
    return this.atTheLine(dt);
  }

  play(dt) {
    this.calm -= dt;
    for (const player of this.players) this.still.set(player, player.speed < 0.7 && !player.lift ? (this.still.get(player) ?? 0) + dt : 0);
    this.watchLines();
    if (this.state.phase === 'live') this.watchPaint(dt);
    if (this.state.phase !== 'live') return;
    super.play(dt);
    const { holder } = this.court.ball;
    if (holder && !this.isYours(holder)) this.stayInside(holder);
    for (const player of this.membersOf(1 - this.state.ball)) if (!this.isYours(player) && player.action === 'free') this.careful(player);
    // A foul on a shot that never came
    if (this.hit && (this.hit.time += dt) > 3) this.freeThrows(this.hit.on, 2 + this.hit.extra);
  }

  watchLines() {
    const { ball } = this.court;
    const { holder } = ball;
    if (holder) {
      if (!isOut(holder.position)) this.comesIn = false;
      else if (!this.comesIn && !inTheAir(holder) && !ball.shot) this.loses(holder.team, holder.position.z > 0 ? 'OVER THE HALF-COURT LINE' : 'OUT OF BOUNDS');
      return;
    }
    const rolls = ball.state === 'free' || ball.state === 'loose';
    if (!rolls || ball.shot || this.next || ball.position.y > 0.25 || !isOut(ball.position)) return;
    const { team } = this.touched ?? this.starter;
    // Knocked out by a defender: the clock goes on where it was.
    if (team !== this.state.ball) this.keep = this.shotLeft;
    this.loses(team, 'OUT OF BOUNDS', `Last touched by ${(this.touched ?? this.starter).character.shortName}: ${team === 0 ? 'their' : 'your'} ball`);
  }

  // Attackers may only stay in the paint for 3 seconds.
  watchPaint(dt) {
    const { court, state } = this;
    const keeper = court.ball.holder ?? court.ball.receiver;
    const counts = keeper?.team === state.ball && !state.mustClear && !court.ball.shot;
    for (const player of this.membersOf(state.ball)) {
      const before = this.inPaint.get(player) ?? 0;
      const now = counts && inPaint(player.position) ? before + (court.isShooting(player) ? 0 : dt) : 0;
      this.inPaint.set(player, now);
      if (now > PAINT_SECONDS - 1 && before <= PAINT_SECONDS - 1 && this.isYours(player)) court.say('Get out of the paint! Only 3 seconds are allowed');
      if (now > PAINT_SECONDS) {
        this.loses(player.team, '3 SECONDS', `${player.character.shortName} stayed in the paint too long`);
        return;
      }
    }
  }

  // A computer player with the ball slows down in time before a line.
  stayInside(player) {
    const { position, velocity, wish } = player;
    const room = (speed) => EDGE + (speed * speed) / 20;
    const [sideX, sideZ] = [Math.sign(position.x) || 1, position.z > -10 ? 1 : -1];
    const toSide = LINES.side - Math.abs(position.x);
    if (toSide < room(Math.max(0, velocity.x * sideX)) && wish.x * sideX > 0) wish.x = toSide < EDGE ? -sideX * 0.5 : 0;
    const toEnd = sideZ > 0 ? -position.z : position.z + LINES.base;
    if (this.comesIn) return;
    if (toEnd < room(Math.max(0, velocity.z * sideZ)) && wish.z * sideZ > 0) wish.z = toEnd < EDGE ? -sideZ * 0.5 : 0;
  }

  // ---- for the computer players -----------------------------------------------------------------------
  patience() {
    return clamp((Math.min(this.shotLeft, this.left) - 8) / 10, 0, 1);
  }

  hurries(player) {
    return Math.min(this.shotLeft, this.left) < 1.4 || (this.inPaint.get(player) ?? 0) > PAINT_SECONDS - 0.8;
  }

  // ---- for the screen ----------------------------------------------------------------------------------
  get task() {
    const { line } = this;
    if (!line || this.state.over) return super.task;
    const { shooter, of, left } = line;
    const which = of > 1 ? ` ${Math.min(of, of - left + 1)} of ${of}` : '';
    return shooter.team === 0 ? `Your free throw${which}` : `${shooter.character.shortName}: free throw${which}`;
  }

  sides() {
    const { fouls, bonus } = this.state;
    return super.sides().map((side, team) => ({ ...side, fouls: fouls[team], bonus: bonus[1 - team] }));
  }

  clock() {
    const { clock, shotClock } = this.state;
    const time = minutes(clock);
    return shotClock === null ? { main: time, label: 'TIME' } : { top: time, main: String(shotClock), label: 'SHOT CLOCK' };
  }

  board() {
    const { quarter } = this.state;
    return { ...super.board(), line1: '3 AGAINST 3', line2: quarter > 4 ? 'OVERTIME' : `QUARTER ${quarter}` };
  }
}
