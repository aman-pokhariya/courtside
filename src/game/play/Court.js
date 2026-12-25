// The running game world: the players, the ball and what happens between them.
// Plain JavaScript that also runs in Node, so games can be tested without a
// browser. GameStage.jsx calls update() before every frame; Match.jsx sets the
// rules of the chosen mode.
import { Vector3 } from 'three';
import { COURT_BOUNDS } from '../court/courtConfig.js';
import { getGreenWindow, getShotZone, withoutDunk } from '../modes/scoring.js';
import { gameEvents } from '../state/events.js';
import { live } from '../state/live.js';
import { Ball } from './Ball.js';
import { aimAt, handUp, interceptChance, isGuarded, isShielded, pressureOn, stealChance } from './defence.js';
import { startDunk } from './moves/dunk.js';
import { startFake } from './moves/fake.js';
import { startJump } from './moves/jump.js';
import { cancelShot, lowerBall, releaseShot, startJumpShot } from './moves/jumpShot.js';
import { chooseFinish, startLayup } from './moves/layup.js';
import { startPass } from './moves/pass.js';
import { REACH_RANGE, startReach, startStumble } from './moves/reach.js';
import { startStepBack } from './moves/stepBack.js';
import { flatDistance, hoopById, nearestHoop, rimPoint, toLocal } from './space.js';
import { BODY_GAP, CATCH_HEIGHT, CATCH_HEIGHT_UP, CATCH_REACH, PICK_UP_HEIGHT, PICK_UP_REACH } from './tuning.js';

// What a mode decides. Each one replaces the parts it needs.
export const DEFAULT_RULES = {
  spot: null,                 // { x, z, radius }: shots only count from in here
  movementLocked: false,
  noDunks: false,
  hoopFor: (player) => nearestHoop(player.position),
  greenWindow: (player, zone, ease) => getGreenWindow(player.character, zone, { ease }),
  ballGoesTo: () => null,     // (made) -> the player the ball goes to by itself, or null: get it yourself
  canPickUp: () => true,      // (player)
  pickFinish: (player, finish) => finish, // another layup than the game would choose
  allowShot: null,            // (player, finish) -> why this shot is not allowed, or null
  live: false,                // two teams: steals, blocks, rebounds and defenders who bother a shot
  area: COURT_BOUNDS,         // where players may go
  chanceToSteal: null,        // (thief, holder, chance) -> another chance, 0 = not allowed now
  chanceToIntercept: null,    // (player, chance) -> another chance to catch a pass of the others
  blockReach: () => 0.36,     // (player) -> metres between the raised hand and the ball
  passTarget: null,           // (player) -> the teammate a pass goes to
  switchPlayer: null,         // () you want to control another teammate
  onStep: null,               // (dt) before every step: computer players and referees
  onBallTaken: null,          // (player) someone caught, picked up or was given the ball
  onKnocked: null,            // ('strip' the ball is theirs | 'steal' it's loose | 'block' | 'intercept', by, from)
  onReach: null,              // (thief, holder) somebody grabs at the ball
  onContact: null,            // (runner, other, speed) one of the other team runs into somebody (m/s)
  onGoaltending: null,        // (player, shot) touched on its way down into the basket; without it that's a block
  onMissedReach: null,        // (thief, holder, how) 'dodged' the ball was in the other hand | 'body' hit the arm | 'air'
  onPass: null,               // (from, to) the ball has left the hands
  onFake: null,               // (player)
  onHandChange: null,         // (player) the ball goes to their other hand
  onShotTaken: null,          // (shot)
  onShotResolved: null,       // (shot)
  onBallState: null,          // (state)
  say: null,                  // (text) a short message for the player
};

const BLOCK_SECONDS = 0.4; // after that the ball is out of reach, or on its way down
const SHOOTING = new Set(['charging', 'queued', 'shooting', 'layup', 'dunking']);
const POKE = 0.35;         // how often a grab right beside the ball still touches it
const hand = new Vector3();

export class Court {
  constructor() {
    this.players = [];
    this.me = null;           // the player you control
    this.focus = null;        // who the camera follows
    this.aimed = null;        // { to, risk }: where your pass would go
    this.sight = null;        // { eye, way }: where the dot in the middle of your screen points
    this.ball = new Ball(this);
    this.rules = { ...DEFAULT_RULES };
    this.paused = false;
    this.locked = false;      // nobody can start anything (countdown, results)
    this.dead = false;        // the ball is not in play (between two points)
    this.atLine = null;       // the player who shoots a free throw: nobody else may do anything
    this.quiet = false;       // no dribbling sounds (behind the menu)
    this.autoHand = false;    // your player changes hands by itself when somebody grabs
    this.lastMade = false;
    // Read by the shot meter on screen.
    this.meter = { charging: false, power: 0, window: null, zone: null, live: null, insideSpot: true };
    this.nets = { north: { current: 0 }, south: { current: 0 } }; // 1 = the net jumps
  }

  setPlayers(players, me = players[0]) {
    this.players = players;
    this.control(me);
    this.reset(me);
  }

  // From now on you play this one.
  control(player) {
    if (this.me && this.me !== player) {
      this.cancelShoot(this.me);
      Object.assign(this.me, { holdsShoot: false, shootsNext: false, facing: null, ahead: 0 });
    }
    this.me = this.focus = player;
  }

  // Everyone stops, and `holder` has the ball.
  reset(holder = this.me) {
    this.players.forEach((player) => player.reset());
    this.ball.shot = null;
    this.ball.velocity.set(0, 0, 0);
    this.ball.catching = 0;
    this.dead = false;
    this.atLine = null;
    this.lastMade = false;
    this.meter.charging = false;
    this.meter.lastAt = 0;
    if (holder) this.ball.setState('held', holder);
  }

  say(text) {
    this.rules.say?.(text);
  }

  // Only what concerns you, not the computer players.
  tell(player, text) {
    if (player === this.me) this.say(text);
  }

  // ---- shooting ------------------------------------------------------------
  insideSpot(player) {
    const { spot } = this.rules;
    return !spot || flatDistance(player.position, spot) <= spot.radius;
  }

  zoneOf(player, hoop = this.rules.hoopFor(player)) {
    const spot = getShotZone(player.character, player.position.x, player.position.z, hoop.rim);
    if (this.atLine === player) return { ...spot, zone: 'free', three: false };
    return this.rules.noDunks ? withoutDunk(spot) : spot;
  }

  // Is this player in the act of shooting? Until the feet are down again.
  isShooting(player) {
    return SHOOTING.has(player.action) || (this.ball.shot?.player === player && player.isInTheAir);
  }

  // Nobody can start anything now, or not this player.
  isStopped(player) {
    return this.paused || this.locked || this.dead || Boolean(this.atLine && this.atLine !== player);
  }

  // ready: the ball is in the shooting hand already.
  pressShoot(player = this.me, ready = false) {
    if (!player || this.isStopped(player)) return;
    player.holdsShoot = true;
    if (player.action !== 'free') return;
    // Pressed while the ball is still on its way: shoot the moment it lands in
    // the hands, if the button is still down then.
    if (this.ball.receiver === player) player.shootsNext = true;
    if (this.ball.holder !== player) return;
    if (!this.insideSpot(player)) {
      this.tell(player, 'Get inside the glowing ring to shoot.');
      return;
    }
    const hoop = this.rules.hoopFor(player);
    const zone = this.zoneOf(player, hoop);
    const { spot, movementLocked, noDunks, pickFinish, allowShot } = this.rules;
    const finish = spot || movementLocked || this.atLine ? null : pickFinish(player, chooseFinish(player, hoop, { noDunks, blocked: this.isGuarded(player) }));
    const no = allowShot?.(player, finish);
    if (no) {
      this.tell(player, no);
      return;
    }
    if (finish === 'dunk') startDunk(player, this, zone, hoop);
    else if (finish) startLayup(player, this, finish, zone, hoop);
    else startJumpShot(player, this, withoutDunk(zone), hoop, ready);
  }

  // Fakes and step-backs. Not where you have to stand still or in a ring.
  startMove(start, player) {
    if (this.isStopped(player) || player?.action !== 'free' || this.ball.holder !== player || this.rules.spot || this.rules.movementLocked || this.atLine) return;
    start(player, this);
  }

  fake(player = this.me) {
    this.startMove(startFake, player);
    if (player?.action === 'faking') this.rules.onFake?.(player);
  }

  stepBack(player = this.me) {
    this.startMove(startStepBack, player);
  }

  // A crossover: the ball goes to the other hand.
  changeHand(player = this.me) {
    if (this.isStopped(player) || player?.action !== 'free' || this.ball.holder !== player || !player.changeHand()) return;
    this.rules.onHandChange?.(player);
    gameEvents.emit('dribble:cross', { mine: player === this.me });
  }

  // To a teammate. Also out of a jump shot that you haven't let go yet.
  pass(player = this.me, to = this.rules.passTarget?.(player)) {
    if (this.isStopped(player) || this.atLine || !to || to === player || this.ball.holder !== player) return;
    if (player.action === 'charging') {
      player.action = 'free';
      player.relax();
    }
    if (player.action !== 'free' && player.action !== 'lowering') return;
    startPass(player, this, to);
  }

  // Called by the move.
  throwPass(player, to) {
    if (this.ball.holder !== player) return;
    this.ball.throwTo(to, player);
    this.rules.onPass?.(player, to);
  }

  // A pass right past an opponent: they may catch it. Everybody gets one try.
  lookForInterceptions() {
    const { ball } = this;
    const { by, tried, from } = ball.pass;
    for (const player of this.players) {
      if (player.team === by.team || tried.has(player) || (player.action !== 'free' && player.action !== 'jumping')) continue;
      if (flatDistance(player.position, ball.position) > CATCH_REACH || ball.position.y > CATCH_HEIGHT * player.heightScale + player.lift) continue;
      tried.add(player);
      const chance = interceptChance(player, from, ball.receiver.position);
      if (Math.random() > (this.rules.chanceToIntercept?.(player, chance) ?? chance)) continue;
      this.lastMade = false;
      this.rules.onKnocked?.('intercept', player, by);
      this.give(player);
      return;
    }
  }

  // After those: on into the shot if the button is down, else back to dribbling.
  goOn(player) {
    if (player.holdsShoot) this.pressShoot(player, true);
    if (player.action === 'free') lowerBall(player);
  }

  // ---- defence -------------------------------------------------------------------
  // The other team has the ball, or nobody has it.
  isDefending(player = this.me) {
    const { live: isLive } = this.rules;
    return isLive && this.ball.holder?.team !== player?.team && this.ball.receiver?.team !== player?.team;
  }

  // Up with the arms: for a block or a rebound.
  jump(player = this.me) {
    if (this.isStopped(player) || !this.rules.live || player?.action !== 'free' || player.isInTheAir || this.ball.holder === player) return;
    startJump(player, this);
  }

  // Somebody grabs at the ball of this player: { victim, side, left }, see moves/reach.js
  reachFor(player) {
    for (const { move } of this.players) if (move?.reach?.victim === player && move.reach.left > 0) return move.reach;
    return null;
  }

  // Somebody grabs at the hand you have the ball in: change hands!
  get threat() {
    const { me } = this;
    if (!me || this.ball.holder !== me) return null;
    const reach = this.reachFor(me);
    return reach?.side === me.hand ? reach : null;
  }

  // Is there somebody whose ball this player could grab at?
  canReach(player = this.me) {
    const { holder } = this.ball;
    return Boolean(this.rules.live && holder && holder.team !== player.team && flatDistance(player.position, holder.position) < REACH_RANGE);
  }

  // What the dot in the middle of the screen points at: 'ball', 'near' or 'far',
  // or null without a dot (phones, a free mouse).
  get aim() {
    return this.sight && aimAt(this.sight, this.ball.position);
  }

  // Would a grab with the dot get the ball right now?
  get isOnBall() {
    return this.canReach() && this.aim === 'ball' && this.howGrabbed(this.me, this.ball.holder, null, 'ball') === 'strip';
  }

  // A grab at the ball of somebody close by. windUp: seconds in which everybody
  // can see it coming (computer players).
  reach(player = this.me, windUp = 0) {
    if (this.isStopped(player) || player?.action !== 'free' || player.isInTheAir || !this.canReach(player)) return;
    const { holder } = this.ball;
    startReach(player, this, { windUp, aim: player === this.me ? this.aim : null });
    this.rules.onReach?.(player, holder);
  }

  // How did the grab end? Called by the move. side: the hand that had the ball
  // when it began, aim: what the dot pointed at then.
  // 'strip' they have the ball, 'poke' it's loose, else see onMissedReach
  grab(player, { side = null, aim = null } = {}) {
    const { ball } = this;
    const { holder } = ball;
    if (!this.canReach(player)) return 'air';
    const result = this.howGrabbed(player, holder, side, aim);
    if (result !== 'strip' && result !== 'poke') {
      this.rules.onMissedReach?.(player, holder, result);
      return result;
    }
    const [dx, dz] = [player.position.x - holder.position.x, player.position.z - holder.position.z];
    const length = Math.hypot(dx, dz) || 1;
    holder.noHands = 0.7;
    startStumble(holder, 0.4, Math.random() < 0.5 ? -1 : 1);
    ball.shot = null; // let go of the button already, but not of the ball: no shot
    this.lastMade = false;
    // Poked past the thief, so they have the best way to it.
    if (result === 'poke') ball.knock((dx / length) * 3.1, 2.2, (dz / length) * 3.1);
    this.rules.onKnocked?.(result === 'poke' ? 'steal' : 'strip', player, holder);
    if (result === 'strip') {
      player.end();
      this.give(player);
    }
    return result;
  }

  howGrabbed(player, holder, side, aim) {
    const { ball, rules } = this;
    const chanceOf = (chance) => rules.chanceToSteal?.(player, holder, chance) ?? chance;
    if (chanceOf(1) === 0) return 'air';
    if (holder.action === 'layup' || holder.action === 'dunking') return 'body'; // the ball is up already
    if (side !== null && holder.hand !== side) return 'dodged';
    if (aim === 'ball') return isShielded(player, holder, ball.position) ? 'body' : 'strip';
    if (aim === 'near') return Math.random() < POKE ? 'poke' : 'body';
    if (aim === 'far') return 'air';
    if (Math.random() < chanceOf(stealChance(player, holder, ball.position))) return Math.random() < 0.5 ? 'strip' : 'poke';
    return Math.random() < 0.6 ? 'body' : 'air';
  }

  isGuarded(player) {
    return this.rules.live && isGuarded(player, this.players, rimPoint(this.rules.hoopFor(player)));
  }

  // How much the other team bothers a shot from here, 0..1.
  pressureOn(player) {
    return this.rules.live ? pressureOn(player, this.players, rimPoint(this.rules.hoopFor(player))) : 0;
  }

  // A raised hand in the way of a shot that has just left the hand.
  lookForBlocks() {
    const { ball } = this;
    const { shot, flight } = ball;
    if (ball.state !== 'flight' || !shot || flight.arrived || flight.bank || flight.elapsed > BLOCK_SECONDS) return;
    for (const player of this.players) {
      if (player.team === shot.player.team || player.action !== 'jumping' || player.lift < 0.1) continue;
      if (handUp(hand, player).distanceTo(ball.position) > this.rules.blockReach(player)) continue;
      const rim = rimPoint(hoopById(shot.hoopId));
      if (this.rules.onGoaltending && ball.velocity.y < 0 && ball.position.y > rim.y) {
        // Too late for a block. It goes on into the basket (or beside it) by itself.
        if (shot.made && !shot.tended) this.rules.onGoaltending(player, shot);
        shot.tended = true;
        return;
      }
      const [dx, dz] = [player.position.x - rim.x, player.position.z - rim.z];
      const length = Math.hypot(dx, dz) || 1;
      const push = 3 + Math.random() * 1.8;
      const aside = (Math.random() - 0.5) * 2.4;
      ball.knock((dx / length) * push + (dz / length) * aside, 0.8 + Math.random(), (dz / length) * push - (dx / length) * aside);
      shot.player.noHands = 0.5;
      this.finishShot(false, { blocked: true });
      this.rules.onKnocked?.('block', player, shot.player);
      return;
    }
  }

  // A certain layup, for computer players. False if they can't right now.
  layIn(player, kind) {
    if (this.paused || player.action !== 'free' || this.ball.holder !== player) return false;
    const hoop = this.rules.hoopFor(player);
    startLayup(player, this, kind, this.zoneOf(player, hoop), hoop);
    return true;
  }

  // power: where the needle was (left out: where it is now).
  releaseShoot(player = this.me, power = undefined) {
    if (!player) return;
    player.holdsShoot = false;
    player.shootsNext = false;
    if (this.paused || !player.isCharging) return;
    const shot = player.move ? player.move.release(power) : releaseShot(player, this, power);
    if (player === this.me) Object.assign(this.meter, { charging: false, lastPower: shot.power, lastGrade: shot.grade, lastAt: performance.now() });
  }

  cancelShoot(player = this.me) {
    if (player) cancelShot(player);
  }

  // Called by the moves and the ball.
  takeShot(shot) {
    Object.assign(shot, { x: shot.player.position.x, z: shot.player.position.z, pressure: this.pressureOn(shot.player) });
    this.ball.shot = shot;
    this.rules.onShotTaken?.(shot);
  }

  finishShot(made, extra = {}) {
    if (!this.ball.shot) return;
    const shot = { ...this.ball.shot, ...extra, made };
    this.ball.shot = null;
    this.lastMade = made;
    if (made) shot.player.wantsToCelebrate = shot.zone === 'dunk' || shot.zone === 'deep' || shot.zone === 'heave' || (shot.three && shot.grade === 'perfect') || Math.random() < 0.25;
    this.rules.onShotResolved?.(shot);
  }

  pulseNet(hoopId) {
    this.nets[hoopId].current = 1;
  }

  // ---- the ball changes hands --------------------------------------------------
  give(player) {
    // Into the hand on the side where the ball comes from.
    player.takeIn(toLocal(hand, this.ball.position, player).x > 0.12 ? 1 : -1);
    player.guarding = null;
    this.ball.caught();
    this.ball.setState('held', player);
    this.rules.onBallTaken?.(player);
    gameEvents.emit('ball:dribble', { strength: 0.6 });
    if (player.shootsNext) {
      player.shootsNext = false;
      if (player.holdsShoot) this.pressShoot(player);
    }
  }

  recallBall() {
    const { ball } = this;
    if ((ball.state !== 'loose' && ball.state !== 'free') || ball.shot || !this.me || this.locked || this.rules.live) return;
    const player = this.rules.ballGoesTo(this.lastMade) ?? this.me;
    ball.passTo(player, 0);
    this.tell(player, 'Ball recalled.');
  }

  // After every step of a bouncing ball.
  afterBounce(onFloor) {
    const { ball } = this;
    if (ball.shot) return;
    const next = ball.state === 'free' && onFloor ? this.rules.ballGoesTo(this.lastMade) : null;
    if (next && !next.move) {
      ball.passTo(next, this.lastMade ? 0.35 : 0.5);
      return;
    }
    if (ball.state === 'free' && ball.velocity.y === 0 && Math.hypot(ball.velocity.x, ball.velocity.z) < 0.6) {
      ball.setState('loose');
      if (!this.rules.live) this.say('Rebound! Run to the ball.');
    }
    this.pickUp();
  }

  // Whoever is closest to a ball that nobody has takes it: off the floor, and
  // against others also out of the air.
  pickUp() {
    const { ball, rules } = this;
    let taker = null;
    let nearest = rules.live && ball.state !== 'loose' ? CATCH_REACH : PICK_UP_REACH;
    for (const player of this.players) {
      const up = rules.live && player.action === 'jumping';
      if ((player.action !== 'free' && !up) || player.noHands > 0 || !rules.canPickUp(player)) continue;
      const height = up ? CATCH_HEIGHT_UP * player.heightScale + player.lift : rules.live ? CATCH_HEIGHT * player.heightScale : PICK_UP_HEIGHT;
      const distance = flatDistance(player.position, ball.position);
      if (ball.position.y >= height || distance >= nearest) continue;
      nearest = distance;
      taker = player;
    }
    if (taker) this.give(taker);
  }

  // ---- one step -------------------------------------------------------------------
  // Browsers that round their clock can report two pictures at the same moment:
  // then dt is 0, and nothing has moved.
  update(dt) {
    if (!dt || this.paused || !this.me) return;
    this.rules.onStep?.(dt);
    for (const player of this.players) {
      player.area = this.rules.area;
      player.update(dt, this);
    }
    this.keepApart();
    if (this.rules.live) this.bother();
    this.ball.update(dt);
    if (this.rules.live) this.lookForBlocks();
    this.updateMeter();
    this.publish();
  }

  // The green gets smaller while a defender comes closer, also after you pressed.
  bother() {
    for (const player of this.players) if (player.isCharging) {
      const { charge } = player;
      charge.window = this.rules.greenWindow(player, charge.zone.zone, charge.ease);
    }
  }

  // Nobody runs through anybody else. Whoever runs gives way to someone who
  // stands, and a light player to a heavy one.
  keepApart() {
    const { players } = this;
    for (let i = 0; i < players.length; i += 1) for (let j = i + 1; j < players.length; j += 1) {
      const [a, b] = [players[i], players[j]];
      const [dx, dz] = [b.position.x - a.position.x, b.position.z - a.position.z];
      const distance = Math.hypot(dx, dz);
      if (distance >= BODY_GAP) continue;
      const [x, z] = distance > 0.01 ? [dx / distance, dz / distance] : [1, 0];
      const [ya, yb] = [a, b].map((player) => (player.move ? 0.03 : player.speed > 1 ? 1 : 0.35) / player.heft);
      const share = ya / (ya + yb);
      const overlap = BODY_GAP - distance;
      // A bit sideways as well: two who run at each other slip past.
      const slip = overlap * 0.35;
      a.nudge((-x * overlap - z * slip) * share, (-z * overlap + x * slip) * share);
      b.nudge((x * overlap + z * slip) * (1 - share), (z * overlap - x * slip) * (1 - share));
      if (a.team === b.team) continue;
      const { onContact } = this.rules;
      if (onContact) {
        const [mine, theirs] = [a.velocity.x * x + a.velocity.z * z, -b.velocity.x * x - b.velocity.z * z];
        if (mine > 0) onContact(a, b, mine);
        if (theirs > 0) onContact(b, a, theirs);
      }
      // Pushing somebody costs speed: more the heavier they are.
      a.bump(x, z, b.heft);
      b.bump(-x, -z, a.heft);
    }
  }

  updateMeter() {
    const { me, meter, ball } = this;
    meter.charging = me.isCharging;
    if (meter.charging) Object.assign(meter, { power: me.charge.value, window: me.charge.window, zone: me.charge.zone });
    // Somebody else has the ball: how far away you are doesn't matter then.
    const mine = ball.holder ? ball.holder === me : !this.rules.live;
    meter.live = mine ? this.zoneOf(me) : null;
    if (mine && this.isGuarded(me)) meter.live = withoutDunk(meter.live);
    meter.insideSpot = this.insideSpot(this.focus);
    meter.pressure = this.rules.live && meter.live ? this.pressureOn(me) : null;
  }

  // For the effects, the venue and the display (state/live.js).
  publish() {
    const { me, ball } = this;
    live.players = this.players;
    live.player.position.set(me.position.x, me.lift, me.position.z);
    live.player.yaw = me.yaw;
    live.player.speed = me.speed;
    live.player.heightM = me.character.heightM;
    live.ball.position.copy(ball.position);
    live.ball.velocity.copy(ball.velocity);
    live.ball.inFlight = ball.state === 'flight';
    live.ball.held = ball.state === 'held';
  }
}
