// Decides what everybody in a stand does: sit and watch, talk to a neighbour,
// clap, jump up for a dunk, sit down again. No three.js, no React.
//
// The graphics card plays the moves by itself. All it has to know per person
// is which move started when, so most of the time nothing happens here: every
// person has a moment when they decide again.

const SITTING = ['sit', 'lean', 'folded', 'talk', 'clap', 'ouch'];
const CHEERS = ['cheer', 'cheer', 'cheer', 'fist', 'clapUp', 'clapUp', 'wave'];
const IDLE = ['sit', 'sit', 'lean', 'lean', 'folded', 'talk'];

export class CrowdBrain {
  // people: with a `temper` (0 = jumps up for everything, 1 = very calm)
  // moves: { name: { from, frames, fps, loop } }
  constructor({ people, moves, random = Math.random }) {
    this.people = people;
    this.moves = moves;
    this.random = random;
    this.time = 0;
    this.cheer = 0;
    this.groan = 0;
    const { length } = people;
    this.doing = people.map(() => 'sit');
    this.next = new Float64Array(length);    // when they decide again
    this.excited = new Float64Array(length); // until when they stay on their feet or clap
    this.wish = people.map(() => null);      // 'stand', 'clap' or 'ouch'
    // For the graphics card, four numbers per person: first picture, number of
    // pictures (negative: stops at the last one), start time, pictures per second.
    this.now = new Float32Array(length * 4);
    this.then = new Float32Array(length * 4); // the same for the move before
    this.changed = new Set();
    people.forEach((_, i) => {
      this.start(i, this.pick(IDLE), this.between(1, 14));
      // They have been here for a while, and don't all breathe in at once.
      this.now[i * 4 + 2] = -this.between(0, 20);
      this.then.set(this.now.subarray(i * 4, i * 4 + 4), i * 4);
    });
  }

  between(a, b) { return a + (b - a) * this.random(); }

  pick(list) { return list[Math.floor(this.random() * list.length)]; }

  isStanding(i) { return !SITTING.includes(this.doing[i]) && this.doing[i] !== 'down'; }

  // seconds: how long until the next decision (default: once through the move)
  start(i, name, seconds) {
    const { from, frames, fps, loop } = this.moves[name];
    // Everybody claps and jumps at their own speed.
    const pace = fps * (name === 'up' ? this.between(0.9, 1.35) : this.between(0.86, 1.14));
    this.then.set(this.now.subarray(i * 4, i * 4 + 4), i * 4);
    this.now.set([from, loop ? frames : -frames, this.time, pace], i * 4);
    this.doing[i] = name;
    this.next[i] = this.time + (seconds ?? (frames - 1) / pace);
    this.changed.add(i);
  }

  // Something great happened: strength 0..1. Calm people only clap.
  excite(strength) {
    this.people.forEach(({ temper }, i) => {
      const stands = temper < strength * strength * 0.9;
      if (!stands && temper > strength * 1.25) return;
      // Nobody reacts at the same moment, and calm people need longer.
      const delay = 0.06 + this.random() * 0.35 + temper * 0.45;
      this.excited[i] = Math.max(this.excited[i], this.time + delay + this.between(1.6, 2.6) + strength * this.between(0.5, 3));
      if (this.isStanding(i) || this.doing[i] === 'up') return;
      this.wish[i] = stands ? 'stand' : 'clap';
      this.next[i] = Math.min(Math.max(this.next[i], this.doing[i] === 'down' ? this.next[i] : 0), this.time + delay);
    });
  }

  // So close! Some put their hands on their heads.
  sigh(strength) {
    this.people.forEach(({ temper }, i) => {
      if (temper > strength * 0.4 || !['sit', 'lean', 'folded'].includes(this.doing[i])) return;
      this.wish[i] = 'ouch';
      this.next[i] = this.time + 0.1 + this.random() * 0.4;
    });
  }

  decide(i, hype) {
    const wish = this.wish[i];
    const excited = this.time < this.excited[i];
    if (this.doing[i] === 'up') return this.start(i, this.pick(CHEERS), this.between(1.4, 3));
    if (this.isStanding(i)) {
      if (excited) return this.start(i, this.random() < 0.2 ? 'stand' : this.pick(CHEERS), this.between(1.2, 2.6));
      return this.start(i, 'down');
    }
    this.wish[i] = null;
    if (wish === 'stand' && excited) return this.start(i, 'up');
    if (wish === 'clap' && excited) return this.start(i, 'clap', this.excited[i] - this.time);
    if (wish === 'ouch') return this.start(i, 'ouch', this.between(1.2, 2.4));
    // A good run makes people clap along, and a few can't stay in their seats.
    const { temper } = this.people[i];
    const heat = Math.max(0, hype - 0.4);
    if (this.random() < heat * 0.5 * (1.2 - temper)) {
      this.excited[i] = this.time + this.between(2, 5);
      if (temper < heat * 0.35) return this.start(i, 'up');
      return this.start(i, 'clap', this.between(1.6, 4));
    }
    return this.start(i, this.pick(IDLE), this.between(5, 16));
  }

  // pulse: { cheer, groan, hype }, 0..1 each: how loud it is right now.
  // Afterwards `changed` lists the people who started something new.
  update(dt, { cheer = 0, groan = 0, hype = 0.35 }) {
    this.time += dt;
    this.changed.clear();
    if (cheer > this.cheer + 0.15) this.excite(cheer);
    if (groan > this.groan + 0.15) this.sigh(groan);
    this.cheer = cheer;
    this.groan = groan;
    for (let i = 0; i < this.next.length; i += 1) if (this.time >= this.next[i]) this.decide(i, hype);
    return this.changed;
  }
}
