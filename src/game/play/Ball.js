// The ball: in someone's hands, flying to the rim, bouncing around or on its
// way to a player. Its flight always shows the outcome that was decided when
// the shot was released.
import { Vector3 } from 'three';
import { PLAY_BALL_RADIUS as R } from '../court/dribbleMotion.js';
import { pushOut } from '../court/obstacles.js';
import { gameEvents } from '../state/events.js';
import { live } from '../state/live.js';
import { PASS_SPEED } from './defence.js';
import { LAYUPS } from './moves/layup.js';
import { clamp, floorHeight, hoopById, nearestHoop, rimPoint, toWorld } from './space.js';
import { BEYOND, GRAVITY } from './tuning.js';

const HANDS = new Vector3(-0.3, 1.0, 0.35); // where a pass is caught
const RATTLE_SECONDS = 0.42;
const a = new Vector3();
const spot = (p) => ({ x: p.x, y: p.y, z: p.z });

export class Ball {
  constructor(court) {
    this.court = court;
    this.position = new Vector3(0, 1, 8);
    this.velocity = new Vector3();
    this.turn = 0;             // how far it has rolled, for drawing
    // 'held' | 'flight' (a shot) | 'free' (bouncing) | 'loose' (lying still) | 'pass' (on its way to a player)
    this.state = 'held';
    this.holder = null;
    this.receiver = null;
    this.shot = null;          // the shot that hasn't been decided yet
    this.flight = { elapsed: 0, duration: 1, arrived: false, rattling: false, bank: false };
    this.pass = { from: new Vector3(), elapsed: 0, duration: 1, delay: 0, arc: 1, by: null, tried: new Set() };
    this.late = null;          // seconds the ball already flew when it left the hand
    this.catching = 0;         // 1..0: on the way from where it was caught into the hands
    this.caughtAt = new Vector3();
  }

  // Into the hands of a player, without a jump in the picture.
  caught() {
    this.caughtAt.copy(this.position);
    this.catching = 1;
  }

  // Slapped away (a block or a steal).
  knock(x, y, z) {
    this.velocity.set(x, y, z);
    this.setState('free');
  }

  setState(state, player = null) {
    // In the hands of somebody else or on the way to them: that shot is over.
    if (state === 'held' || state === 'pass') this.shot = null;
    this.holder = state === 'held' ? player : null;
    this.receiver = state === 'pass' ? player : null;
    if (this.state === state) return;
    this.state = state;
    this.court.rules.onBallState?.(state);
  }

  // Flies to a point in `seconds`; gravity bends the way there.
  throwAt(x, y, z, seconds) {
    const { position: p, velocity } = this;
    velocity.set((x - p.x) / seconds, (y - p.y + 0.5 * GRAVITY * seconds * seconds) / seconds, (z - p.z) / seconds);
    Object.assign(this.flight, { elapsed: 0, duration: seconds, arrived: false });
  }

  // Leaves the shooter's hand, from where it is now.
  shoot(shot, late = 0) {
    this.flight.bank = false;
    const hoop = hoopById(shot.hoopId);
    const [rx, ry, rz] = hoop.rim;
    const { x, z } = this.position;
    const [dx, dz] = [rx - x, rz - z];
    const distance = Math.hypot(dx, dz) || 1;
    const [towardX, towardZ] = [dx / distance, dz / distance];
    const layup = LAYUPS[shot.style];
    const seconds = layup?.flight ?? clamp(0.62 + distance * 0.034, 0.64, 1.5);
    switch (shot.outcome) {
      case 'swish':
        this.throwAt(rx, ry + 0.05, rz, seconds);
        break;
      case 'make':
        if (layup && shot.style !== 'floater') { // off the glass
          this.throwAt(rx + (x - rx) * 0.35, ry + 0.42, hoop.backboardZ + hoop.dirZ * 0.26, seconds * 0.6);
          this.flight.bank = true;
        } else this.throwAt(rx + towardX * 0.12, ry + 0.07, rz + towardZ * 0.12, seconds);
        break;
      case 'rim-in':
      case 'rim-out': // the front of the rim
        this.throwAt(rx - towardX * 0.36, ry + 0.1, rz - towardZ * 0.36, seconds);
        break;
      case 'short': {
        const share = 0.72 + Math.random() * 0.16;
        this.throwAt(x + dx * share, ry - 0.45, z + dz * share, seconds);
        break;
      }
      default: // 'long': off the glass
        this.throwAt(rx + (Math.random() - 0.5) * 0.5, ry + 0.6, hoop.backboardZ + hoop.dirZ * 0.24, seconds);
    }
    this.flight.rattling = false;
    this.late = late;
    this.setState('flight');
    gameEvents.emit('shot:leave');
  }

  // Goes down through the net.
  dropThrough(hoop, speedY, speedZ, above = 0) {
    const [x, y, z] = hoop.rim;
    this.position.set(x, y + above, z);
    this.velocity.set(0, speedY, speedZ);
    this.setState('free');
    this.court.pulseNet(hoop.id);
  }

  // Goes to a player by itself, after `delay` seconds of rolling on.
  passTo(player, delay = 0.25) {
    const duration = clamp(0.35 + this.position.distanceTo(player.position) * 0.035, 0.4, 0.9);
    this.travelTo(player, { delay, duration, arc: 0.8 + duration * 0.8 });
  }

  // Thrown hard and flat from one player to another.
  throwTo(player, by) {
    const distance = this.position.distanceTo(player.position);
    this.travelTo(player, { delay: 0, duration: clamp(distance / PASS_SPEED, 0.2, 0.9), arc: 0.05 + distance * 0.045, by });
  }

  // arc: metres above the straight line. by: who threw it (then others can intercept it).
  travelTo(player, { delay, duration, arc, by = null }) {
    Object.assign(this.pass, { elapsed: 0, delay, duration, arc, by });
    this.pass.from.copy(this.position);
    this.pass.tried.clear();
    this.setState('pass', player);
  }

  update(dt) {
    const late = this.late;
    this.late = null;
    if (this.state === 'held') this.follow(dt);
    else if (this.state === 'flight') this.fly(late ?? dt);
    else if (this.state === 'pass') this.travel(dt);
    else this.bounce(dt);
  }

  fall(dt) {
    this.position.addScaledVector(this.velocity, dt);
    this.position.y -= 0.5 * GRAVITY * dt * dt;
    this.velocity.y -= GRAVITY * dt;
  }

  follow(dt) {
    const { holder, position } = this;
    if (holder.motion.isDribbling) {
      // Keep the bounce on the floor for taller (scaled) players.
      a.copy(holder.dribble.ball);
      a.y = R / holder.heightScale + (a.y - R);
      toWorld(position, a, holder);
      position.y = Math.max(position.y, R + floorHeight(position.x, position.z));
      this.turn += dt * (0.7 + holder.speed * 0.22);
    } else if (!holder.move) toWorld(position, holder.pose.ball, holder); // a move carries the ball itself
    if (this.catching > 0) {
      this.catching = Math.max(0, this.catching - dt / 0.16);
      position.lerp(this.caughtAt, this.catching ** 2);
    }
  }

  fly(dt) {
    const { position: p, velocity: v, flight, shot, court } = this;
    const hoop = hoopById(shot?.hoopId);
    const [rx, ry, rz] = hoop.rim;
    const rim = rimPoint(hoop);
    flight.elapsed += dt;
    this.fall(dt);
    this.turn -= dt * 9.5;
    if (!flight.arrived && flight.elapsed >= flight.duration && shot) {
      flight.arrived = true;
      if (flight.bank) {
        flight.bank = false;
        gameEvents.emit('backboard:hit', { position: spot(p), strength: 0.35 });
        this.throwAt(rx, ry + 0.05, rz, 0.36);
        return;
      }
      if (flight.rattling) {
        gameEvents.emit('rim:hit', { position: rim, strength: 0.35 });
        gameEvents.emit('net:swish', { position: rim });
        this.dropThrough(hoop, -3, 0);
        court.finishShot(true, { swish: false });
        return;
      }
      if (shot.outcome === 'swish' || shot.outcome === 'make') {
        if (shot.outcome === 'make') gameEvents.emit('rim:hit', { position: rim, strength: 0.25 });
        gameEvents.emit('net:swish', { position: rim });
        this.dropThrough(hoop, -3.4, hoop.dirZ * 0.15);
        court.finishShot(true, { swish: shot.outcome === 'swish' });
        return;
      }
      if (shot.outcome === 'rim-in') {
        // Hops up off the front of the rim and drops into the middle.
        gameEvents.emit('rim:hit', { position: rim, strength: 0.75 });
        this.throwAt(rx, ry + 0.05, rz, RATTLE_SECONDS);
        flight.rattling = true;
        return;
      }
      if (shot.outcome === 'rim-out') {
        gameEvents.emit('rim:hit', { position: rim, strength: 1 });
        const length = Math.hypot(p.x - rx, p.z - rz) || 1;
        v.set(((p.x - rx) / length) * 2.6 + (Math.random() - 0.5), 3.2, ((p.z - rz) / length) * 2.6);
        this.setState('free');
        court.finishShot(false);
        return;
      }
    }
    if (flight.rattling || flight.bank) return;
    // Everybody may go for a shot that falls short.
    if (flight.arrived && shot?.outcome === 'short' && court.rules.live) {
      this.setState('free');
      court.finishShot(false);
      return;
    }
    this.hitBoard(hoop);
    // Airballs and shots off the glass are decided when they land.
    if (this.hitFloor()) {
      this.setState('free');
      if (this.shot && !this.shot.dunk) court.finishShot(false);
    }
  }

  // Bounces off the floor. Returns true when it touched it.
  hitFloor() {
    const { position: p, velocity: v } = this;
    const floor = floorHeight(p.x, p.z) + R;
    if (p.y > floor) return false;
    p.y = floor;
    if (this.state === 'flight' || Math.abs(v.y) > 1.2) gameEvents.emit('ball:bounce', { position: spot(p), strength: clamp(Math.abs(v.y) / 8, 0.1, 1) });
    v.y = Math.abs(v.y) * 0.56;
    v.x *= 0.78;
    v.z *= 0.78;
    return true;
  }

  hitBoard(hoop) {
    const { position: p, velocity: v } = this;
    const front = hoop.backboardZ + hoop.dirZ * 0.26;
    const past = hoop.dirZ > 0 ? p.z < front : p.z > front;
    if (!past || p.y <= 2.75 || p.y >= 4.2 || Math.abs(p.x) >= 1.2 || Math.sign(v.z) !== -hoop.dirZ) return;
    p.z = front + hoop.dirZ * 0.02;
    v.z = hoop.dirZ * Math.abs(v.z) * 0.55;
    gameEvents.emit('backboard:hit', { position: spot(p), strength: clamp(Math.abs(v.z) / 6, 0.2, 1) });
  }

  bounce(dt) {
    const { position: p, velocity: v, court } = this;
    this.fall(dt);
    this.turn -= dt * v.length() * 2;
    this.hitBoard(nearestHoop(p));
    const touched = this.hitFloor();
    if (touched && v.y < 0.9) {
      v.y = 0;
      v.x *= 0.96;
      v.z *= 0.96;
    }
    // Hoop stanchions and poles
    const hit = pushOut(p, R, live.obstacles, p.y - R);
    if (hit) {
      const into = v.x * hit.x + v.z * hit.z;
      if (into < 0) {
        v.x -= 1.6 * into * hit.x;
        v.z -= 1.6 * into * hit.z;
      }
    }
    const { minX, maxX, minZ, maxZ } = court.rules.area;
    if (p.x < minX - BEYOND || p.x > maxX + BEYOND) { p.x = clamp(p.x, minX - BEYOND, maxX + BEYOND); v.x *= -0.6; }
    if (p.z < minZ - BEYOND || p.z > maxZ + BEYOND) { p.z = clamp(p.z, minZ - BEYOND, maxZ + BEYOND); v.z *= -0.6; }
    court.afterBounce(p.y <= floorHeight(p.x, p.z) + R + 0.02);
  }

  travel(dt) {
    const { position: p, velocity: v, pass, receiver } = this;
    if (pass.delay > 0) {
      // Let it roll on a little; the pass starts from where it is then.
      pass.delay -= dt;
      p.addScaledVector(v, dt * 0.5);
      p.y = Math.max(p.y, floorHeight(p.x, p.z) + R);
      if (pass.delay <= 0) pass.from.copy(p);
      return;
    }
    pass.elapsed += dt;
    const t = clamp(pass.elapsed / pass.duration, 0, 1);
    p.lerpVectors(pass.from, toWorld(a, HANDS, receiver), t);
    p.y += Math.sin(Math.PI * t) * pass.arc;
    this.turn -= dt * 12;
    if (t >= 1) this.court.give(receiver);
    else if (pass.by && t > 0.12) this.court.lookForInterceptions();
  }
}
