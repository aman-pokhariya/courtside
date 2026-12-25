// One player on the court, as plain numbers: where they are, what they are
// doing and how their body should look. It knows nothing about keys, computer
// brains or drawing:
//   - keys, the joystick or a brain fill in `wish` and call the moves in moves/
//   - court/HumanPlayer.jsx reads `motion` and `position` and draws the legend
import { MathUtils, Vector3 } from 'three';
import { getHeightScale, getSpeedFactor } from '../characters/roster.js';
import { COURT_BOUNDS } from '../court/courtConfig.js';
import { advanceDribblePhase, createCross, createDribbleSample, crossSeconds, sampleCross, sampleDribble, startCross } from '../court/dribbleMotion.js';
import { pushOut } from '../court/obstacles.js';
import { createShotPose, SHOT_LAND_SECONDS } from '../court/shotMotion.js';
import { gameEvents } from '../state/events.js';
import { live } from '../state/live.js';
import { isPreparing, updateJumpShot } from './moves/jumpShot.js';
import { clamp, wrapAngle, yawTo } from './space.js';
import { ACCEL, BURST_SECONDS, CELEBRATION_SECONDS, DECEL, PLAYER_RADIUS, RUN_SPEED, SLIDE_RECORDED, SLIDE_SPEED, SPRINT_SPEED, WALK_SPEED } from './tuning.js';

const GEARS = { walk: WALK_SPEED, run: RUN_SPEED, sprint: SPRINT_SPEED };
const CROSS_QUICKER = { 'ankle-breaker': 0.76, crossover: 0.88 }; // signatures

let count = 0;

export class Player {
  constructor(character, { team = 0 } = {}) {
    count += 1;
    this.id = count;
    this.character = character;
    this.team = team;
    this.heightScale = getHeightScale(character);
    this.speedFactor = getSpeedFactor(character);
    this.heft = this.heightScale ** 3 * character.build.torso ** 2; // hard to push away (Shaq 2.9, Curry 0.8)
    this.accel = character.signature?.id === 'crossover' ? ACCEL * 1.8 : ACCEL;
    // How long it takes to change hands (Irving 0.76, Curry 1, Shaq 1.14).
    this.crossing = (1.34 - character.stats.handles * 0.0034) * (CROSS_QUICKER[character.signature?.id] ?? 1);

    this.position = new Vector3();
    this.velocity = new Vector3();
    this.yaw = Math.PI;
    this.lift = 0;              // feet above the floor
    this.lean = 0;              // to the right, in radians
    this.speed = 0;

    // What the player wants: a direction on the court (length 0..1) and a pace.
    this.wish = { x: 0, z: 0, gear: 'run' };
    this.pace = 1;              // slower or faster than usual (difficulty, dribbling)
    this.area = COURT_BOUNDS;   // where they may go
    this.lookAt = null;         // a point to face while standing, or null
    this.guarding = null;       // defence: the point to stay in front of, or null
    this.facing = null;         // the body keeps this yaw (seen through its eyes), or null
    this.noHands = 0;           // seconds until they can catch the ball again

    // 'free' | the jump shot: 'charging' 'queued' 'shooting' 'lowering' |
    // the moves: 'dunking' 'layup' 'faking' 'stepping back' 'passing' |
    // defence: 'jumping' 'reaching' 'stumbling'
    this.action = 'free';
    this.move = null;           // the running move: { update(dt), charging, release() }
    this.bounce = 0;            // dribble: 0..1 through one bounce
    this.hand = -1;             // the ball is in the right (-1) or the left hand (1)
    this.cross = createCross(); // on its way from one hand to the other
    this.crossesNext = false;   // ... and back again right after it
    this.burst = 0;             // seconds that they're quicker after that
    this.ahead = 0;             // 0..1: the ball further in front (seen through your own eyes)
    this.dribble = createDribbleSample();
    this.pose = createShotPose(); // hands, ball and stance while not dribbling
    this.poseTime = -1;         // seconds since the throw of a jump shot began, -1 = none
    this.gather = { elapsed: 0, waiting: false, from: new Vector3() };
    this.charge = { value: 0, direction: 1, window: null, zone: null, hoop: null };
    this.celebration = { id: character.celebration, time: 0, active: false };
    this.wantsToCelebrate = false;
    this.holdsShoot = false;    // the shoot button is down
    this.shootsNext = false;    // ... and was pressed while the ball was on its way
    this.squeak = { cooldown: 0, x: 0, z: 1 };

    // Recorded moves on top of the walking and running (court/moveRig.js): the
    // low stance of a defender, and above it a running move.
    const layer = (name) => ({ name, time: 0, weight: 0, mirror: false });
    this.stance = { guard: layer('guard'), left: layer('slideLeft'), right: layer('slideRight') };
    this.recorded = layer('drive');

    // Read every frame by the drawn body.
    this.motion = {
      speed: 0,
      moveState: 'idle',        // 'idle' | 'walk' | 'run' | 'sprint'
      stridePhase: 0,
      dribble: this.dribble,
      shotPose: this.pose,
      isDribbling: false,
      celebration: this.celebration,
      layers: [this.stance.guard, this.stance.left, this.stance.right, this.recorded],
      // You look through these eyes: then the head isn't drawn. head: where its
      // joint is, in the player's own space (written by court/legendBody.js)
      view: { on: false, head: new Vector3(0, 1.62, 0.06) },
    };
  }

  // Shows a recorded move at a moment of the recording. It fades out by itself.
  // mirror: with left and right swapped
  play(name, time, weight = 1, mirror = false) {
    Object.assign(this.recorded, { name, time, weight, mirror });
  }

  // Moves a little without walking there, but not off the court or into a pole.
  nudge(x, z) {
    const { area } = this;
    this.position.x = clamp(this.position.x + x, area.minX, area.maxX);
    this.position.z = clamp(this.position.z + z, area.minZ, area.maxZ);
    pushOut(this.position, PLAYER_RADIUS, live.obstacles);
  }

  // Runs into somebody in the direction x, z.
  bump(x, z, theirHeft) {
    const into = this.velocity.x * x + this.velocity.z * z;
    if (into <= 0 || this.move) return;
    const lost = into * 0.55 * (theirHeft / (theirHeft + this.heft));
    this.velocity.x -= x * lost;
    this.velocity.z -= z * lost;
  }

  // The shot meter is running.
  get isCharging() {
    return this.action === 'charging' || Boolean(this.move?.charging);
  }

  // Not back on the floor yet, after a jump shot for example.
  get isInTheAir() {
    return this.lift > 0.03;
  }

  // Puts the player somewhere else, looking at a point.
  place(x, z, lookAt) {
    this.position.set(x, 0, z);
    this.velocity.set(0, 0, 0);
    if (lookAt) this.yaw = yawTo(this.position, lookAt);
  }

  // Drops whatever the player was doing (a new game).
  reset() {
    this.velocity.set(0, 0, 0);
    this.wish.x = this.wish.z = 0;
    this.lookAt = this.guarding = null;
    this.noHands = 0;
    this.lift = this.lean = this.speed = 0;
    this.action = 'free';
    this.move = null;
    this.poseTime = -1;
    this.takeIn(-1);
    this.burst = 0;
    this.gather.elapsed = 0;
    this.gather.waiting = false;
    this.celebration.active = false;
    this.wantsToCelebrate = this.holdsShoot = this.shootsNext = false;
    this.motion.layers.forEach((layer) => { layer.weight = 0; });
    this.relax();
  }

  relax() {
    this.pose.strength = this.pose.rightGrip = this.pose.leftGrip = this.pose.lift = 0;
    this.pose.leads = -1;
  }

  // Gets the ball in the right (-1) or left hand (1).
  takeIn(hand) {
    this.hand = hand;
    this.bounce = 0;
    this.cross.active = this.crossesNext = false;
    sampleDribble(this.dribble, 0, this.speed, hand, this.ahead);
  }

  // A crossover: the ball goes to the other hand. Pressed again near the end of
  // one, the next follows by itself.
  changeHand() {
    const { cross } = this;
    if (cross.active) {
      if (cross.time > crossSeconds(cross) * 0.4) this.crossesNext = true;
      return false;
    }
    this.hand *= -1;
    startCross(cross, this.dribble, this.bounce, this.hand, this.crossing);
    this.burst = BURST_SECONDS;
    this.celebration.active = false;
    return true;
  }

  // Takes over the body until `end` is called.
  begin(action, move) {
    this.action = action;
    this.move = move;
    this.poseTime = -1;
    this.celebration.active = false;
    this.cross.active = this.crossesNext = false;
  }

  end() {
    this.action = 'free';
    this.move = null;
    this.relax();
  }

  update(dt, court) {
    const preparing = isPreparing(this);
    const inShotStance = this.poseTime >= 0 && this.poseTime < SHOT_LAND_SECONDS + 0.06;
    const canMove = !this.move && !preparing && this.action !== 'lowering' && !inShotStance && !court.rules.movementLocked && !court.atLine;

    this.noHands = Math.max(0, this.noHands - dt);
    this.burst = Math.max(0, this.burst - dt);
    if (!this.move) this.walk(dt, canMove);
    this.squeakShoes(dt);
    this.turn(dt, preparing || this.action === 'shooting');
    if (this.speed > 0.12) this.motion.stridePhase += this.speed * dt * (this.speed > 4.2 ? 2.15 : 2.85);
    this.bounceBall(dt, court, preparing);

    this.lift = 0;
    if (this.move) this.move.update(dt);
    else {
      updateJumpShot(this, dt, court);
      this.lean += (this.sway() - this.lean) * Math.min(1, dt * 12);
      this.recorded.time += dt;
      this.recorded.weight = Math.max(0, this.recorded.weight - dt / 0.2);
    }
    this.lift = this.pose.lift;
    this.crouch(dt);

    const planted = this.pose.strength > 0.5 && !canMove;
    this.motion.speed = this.speed;
    this.motion.moveState = planted || this.speed <= 0.15 ? 'idle' : this.speed > 6.4 ? 'sprint' : this.speed > 3.2 ? 'run' : 'walk';
    this.celebrate(dt);
  }

  // During a crossover: the shoulders go one way, then the player goes the other.
  sway() {
    const { active, time, side } = this.cross;
    if (!active) return 0;
    return time < crossSeconds(this.cross) * 0.45 ? 0.15 * side : -0.13 * side;
  }

  // Defence, low and facing the ball. Sprinting, they turn round and run.
  get isSliding() {
    return Boolean(this.guarding) && this.action === 'free' && this.wish.gear !== 'sprint' && this.speed < SLIDE_SPEED + 1;
  }

  walk(dt, canMove) {
    const { x, z, gear } = this.wish;
    const length = Math.hypot(x, z);
    const wants = canMove && length > 0.08;
    if (wants) this.celebration.active = false;
    const top = this.guarding && gear === 'run' ? SLIDE_SPEED : GEARS[gear];
    const quicker = this.burst > 0 ? 1 : 0;
    const target = wants ? top * this.speedFactor * this.pace * (1 + 0.12 * quicker) * Math.min(1, length) : 0;
    const blend = Math.min(1, dt * (wants ? this.accel * (1 + 0.5 * quicker) : DECEL));
    this.velocity.x = MathUtils.lerp(this.velocity.x, wants ? (x / length) * target : 0, blend);
    this.velocity.z = MathUtils.lerp(this.velocity.z, wants ? (z / length) * target : 0, blend);
    this.speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.speed > 0.02) {
      this.nudge(this.velocity.x * dt, this.velocity.z * dt);
    } else {
      this.velocity.set(0, 0, 0);
      this.speed = 0;
    }
  }

  // The low stance of a defender: waiting, or sliding to one side.
  crouch(dt) {
    const { guard, left, right } = this.stance;
    const on = this.isSliding || Boolean(this.move?.low);
    const step = Math.min(1, dt * 10);
    const across = this.velocity.x * Math.cos(this.yaw) - this.velocity.z * Math.sin(this.yaw); // to their left
    if (Math.abs(across) > 0.25 * this.speed && this.speed > 0.3) this.slidesLeft = across > 0;
    const slide = on ? clamp((this.speed - 0.3) / 1.2, 0, 1) : 0;
    guard.weight += (Number(on) - guard.weight) * step;
    left.weight += ((this.slidesLeft ? slide : 0) - left.weight) * step;
    right.weight += ((this.slidesLeft ? 0 : slide) - right.weight) * step;
    guard.time += dt;
    const rhythm = dt * clamp(this.speed / (SLIDE_RECORDED * this.heightScale), 0.5, 1.7);
    left.time += rhythm;
    right.time += rhythm;
  }

  // Sneakers squeak on hard cuts.
  squeakShoes(dt) {
    const { squeak } = this;
    squeak.cooldown -= dt;
    if (this.speed <= 3.6) return;
    const x = this.velocity.x / this.speed;
    const z = this.velocity.z / this.speed;
    if (x * squeak.x + z * squeak.z < 0.55 && squeak.cooldown <= 0) {
      gameEvents.emit('shoe:squeak');
      squeak.cooldown = 0.45;
    }
    const blend = Math.min(1, dt * 4);
    squeak.x = MathUtils.lerp(squeak.x, x, blend);
    squeak.z = MathUtils.lerp(squeak.z, z, blend);
  }

  // Toward the hoop while shooting, else toward where the player is going.
  turn(dt, shooting) {
    if (this.move) return;
    let target = null;
    let rate = 10;
    if (shooting) {
      const [x, , z] = this.charge.hoop.rim;
      target = Math.atan2(x - this.position.x, z - this.position.z);
      rate = 14;
    } else if (this.facing !== null) {
      target = this.facing;
      rate = 18;
    } else if (this.isSliding) {
      target = yawTo(this.position, this.guarding);
      rate = 12;
    } else if (this.speed > 0.15) target = Math.atan2(this.velocity.x, this.velocity.z);
    else if (this.lookAt) {
      target = yawTo(this.position, this.lookAt);
      rate = 6;
    }
    if (target !== null) this.yaw += wrapAngle(target - this.yaw) * Math.min(1, dt * rate);
  }

  bounceBall(dt, court, preparing) {
    // A shot can only begin once the ball has come up into the hand.
    const waiting = preparing && this.gather.waiting;
    const { cross } = this;
    this.motion.isDribbling = court.ball.holder === this && !this.move && (this.action === 'free' || waiting);
    if (!this.motion.isDribbling) {
      cross.active = false;
      return;
    }
    let caught = false;
    let onFloor = false;
    if (cross.active) {
      const before = cross.time;
      cross.time += dt;
      onFloor = before < cross.down && cross.time >= cross.down;
      cross.active = cross.time < crossSeconds(cross);
      if (cross.active) sampleCross(this.dribble, cross, this.speed, this.ahead);
      else {
        this.bounce = 0;
        caught = waiting;
      }
    } else {
      const before = this.bounce;
      const next = advanceDribblePhase(before, dt, this.speed);
      caught = waiting && next < before;
      this.bounce = caught ? 0 : next;
      onFloor = before < 0.49 && this.bounce >= 0.49;
    }
    if (onFloor && !court.quiet) gameEvents.emit('ball:dribble', { strength: 0.55 + this.speed / 16 });
    if (!cross.active) sampleDribble(this.dribble, this.bounce, this.speed, this.hand, this.ahead);
    if (caught) {
      this.gather.waiting = this.crossesNext = false;
      this.gather.from.copy(this.dribble.ball);
    } else if (this.crossesNext && !cross.active && this.action === 'free') {
      this.crossesNext = false;
      court.changeHand(this);
    }
  }

  // Once the player has landed and stands still.
  celebrate(dt) {
    const c = this.celebration;
    if (this.wantsToCelebrate && this.action === 'free' && this.speed < 0.3 && this.poseTime < 0) {
      this.wantsToCelebrate = false;
      c.active = true;
      c.time = 0;
      gameEvents.emit('celebrate', { characterId: this.character.id, celebration: this.character.celebration });
    }
    if (!c.active) return;
    c.time += dt;
    if (c.time >= CELEBRATION_SECONDS || this.action !== 'free') c.active = false;
  }
}
