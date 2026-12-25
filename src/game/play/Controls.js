// Keyboard, mouse and touch -> what your player and the camera should do.
//
// The mouse belongs to the game after a click ("pointer lock"): there is no
// cursor, moving it turns the view, and its buttons do this:
//               left                               right
//   with ball   hold and let go: shoot             change hands
//   defence     grab at the ball under the dot     jump: block, rebound
// Esc gives it back, and that pauses the game.
import { rimPoint } from './space.js';

const MOVE_KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyQ: 'turnLeft', KeyE: 'turnRight', ShiftLeft: 'sprint', ShiftRight: 'sprint',
};
const LEFT = 0;
const RIGHT = 2;
const HUGE = 300;            // pixels: browsers sometimes report one step like that out of nowhere
const TRY_AGAIN = 450;       // ms: right after Esc the browser refuses for a moment
const TRIES = 4;
const RESTING = 0.3;         // seconds without moving the mouse: the view may help
const SWING = 0.9;           // seconds in which the view turns to what matters now
const CHEST = 1.12;          // metres
const SHOT = new Set(['charging', 'queued', 'shooting', 'layup', 'dunking']);

export class Controls {
  constructor(court, camera) {
    this.court = court;
    this.camera = camera;
    this.keys = new Set();           // codes of the keys that are down
    this.joystick = { x: 0, y: 0, far: false }; // set by the touch joystick; far: pushed past the edge = sprint
    this.walking = false;            // CapsLock
    this.drag = null;                // { id, x, y } of the finger or mouse that turns the camera
    this.enabled = false;            // only during a game, not behind a menu

    this.element = null;             // the 3D picture
    this.wantsMouse = false;         // a game is running and no menu is open: it should have the mouse
    this.tries = 0;
    this.step = 0;                   // pixels that the mouse moved last time
    this.swing = 0;                  // seconds left, see SWING
    this.before = '';                // who had the ball
    this.onMouse = null;             // (caught) for the display
    this.onEscape = null;            // the browser gave the mouse back: Esc, or another window
    this.onView = null;              // (id) another view was picked
  }

  is(action) {
    for (const code of this.keys) if (MOVE_KEYS[code] === action) return true;
    return false;
  }

  // Let go of everything (pause, countdown, the window lost focus).
  release() {
    this.keys.clear();
    Object.assign(this.joystick, { x: 0, y: 0, far: false });
    this.court.cancelShoot();
    if (this.court.me) Object.assign(this.court.me, { holdsShoot: false, shootsNext: false });
  }

  // ---- what the buttons do ---------------------------------------------------------
  // The big button: shoot, or in defence jump.
  press() {
    const { court } = this;
    if (court.isDefending()) court.jump();
    else court.pressShoot();
  }

  // The small button: fake a shot, or in defence grab at the ball.
  trick() {
    const { court } = this;
    if (court.isDefending()) court.reach();
    else court.fake();
  }

  changeHand() {
    this.court.changeHand();
  }

  // To a teammate, or in defence: play another one.
  pass() {
    this.court.pass();
  }

  switchPlayer() {
    this.court.rules.switchPlayer?.();
  }

  nextView = () => {
    const { id, name } = this.camera.nextView(this.court.me);
    this.court.say(`Camera: ${name}`);
    this.onView?.(id);
  };

  mouseDown(button) {
    const { court } = this;
    const defending = court.isDefending();
    if (button === LEFT) {
      if (defending) court.reach();
      else court.pressShoot();
    } else if (button === RIGHT) {
      if (defending) court.jump();
      else court.changeHand();
    }
  }

  // ---- catching the mouse ----------------------------------------------------------
  get canCatch() {
    return Boolean(this.element?.requestPointerLock);
  }

  get hasMouse() {
    return this.camera.held;
  }

  // Browsers only allow this right after a click or a key.
  catchMouse() {
    this.wantsMouse = true;
    this.tries = 0;
    this.ask();
  }

  async ask() {
    const { element } = this;
    if (!this.wantsMouse || this.hasMouse || !this.canCatch) return;
    try {
      try {
        // Straight from the mouse, without the speed-up of Windows.
        await element.requestPointerLock({ unadjustedMovement: true });
      } catch (error) {
        if (error.name !== 'NotSupportedError') throw error;
        await element.requestPointerLock();
      }
    } catch {
      this.tries += 1;
      if (this.tries < TRIES) setTimeout(() => this.ask(), TRY_AGAIN);
    }
  }

  freeMouse() {
    this.wantsMouse = false;
    if (this.element && document.pointerLockElement === this.element) document.exitPointerLock();
  }

  // When you really turn quickly, the steps get bigger one after the other.
  mouseMoved(dx, dy) {
    const [before, now] = [this.step, Math.hypot(dx, dy)];
    this.step = now;
    if (now < HUGE || now < before * 8) this.camera.turn(dx, dy);
  }

  mouseChanged() {
    const has = document.pointerLockElement === this.element;
    if (has === this.hasMouse) return;
    if (has && !this.wantsMouse) { // too late: a menu is open by now
      document.exitPointerLock();
      return;
    }
    this.camera.hold(has);
    this.drag = null;
    this.onMouse?.(has);
    if (has || !this.wantsMouse) return;
    this.wantsMouse = false;
    this.onEscape?.();
  }

  // ---- every step ------------------------------------------------------------------
  // Turns the wish of your player into a direction on the court.
  update(dt) {
    const { court, camera } = this;
    const { me } = court;
    camera.still = court.paused;
    if (!me) return;
    let [right, forward] = [0, 0];
    if (!court.locked && !court.paused) {
      // In a live game Q and E do something else.
      if (this.is('turnLeft') && !court.rules.live) camera.yaw += dt * 1.8;
      if (this.is('turnRight') && !court.rules.live) camera.yaw -= dt * 1.8;
      right = this.joystick.x + Number(this.is('right')) - Number(this.is('left'));
      forward = -this.joystick.y + Number(this.is('up')) - Number(this.is('down'));
    }
    if (camera.isFree && !camera.orbiting && !court.paused) this.help(dt);
    const [sin, cos] = [Math.sin(camera.yaw), Math.cos(camera.yaw)];
    me.wish.x = cos * right - sin * forward;
    me.wish.z = -sin * right - cos * forward;
    me.wish.gear = this.is('sprint') || this.joystick.far ? 'sprint' : this.walking ? 'walk' : 'run';
    // Through their eyes, the body looks where you look.
    const isEyes = camera.isEyes && !camera.orbiting && court.focus === me;
    for (const player of court.players) player.motion.view.on = isEyes && player === me;
    me.facing = isEyes ? camera.yaw + Math.PI : null;
    me.ahead += (Number(isEyes) - me.ahead) * Math.min(1, dt * 6);
  }

  // You turn the view. It only helps when the other team gets the ball, during a
  // shot, and in defence while the mouse rests.
  help(dt) {
    const { court, camera } = this;
    const { me, ball, rules } = court;
    if (court.focus !== me) return;
    const shoots = ball.holder === me && SHOT.has(me.action);
    const hoop = rimPoint(shoots ? me.charge.hoop : rules.hoopFor(me));
    const rests = camera.rest > RESTING;
    this.swing = Math.max(0, this.swing - dt);
    if (shoots) {
      if (camera.isEyes) camera.guide(dt, hoop, 8);
      else if (rests) camera.guide(dt, hoop, 2.5, camera.pitch);
      return;
    }
    if (!rules.live) return;
    if (court.atLine === me) { // a free throw
      if (rests) camera.guide(dt, hoop, 5, camera.isEyes ? 0.05 : 0.14);
      return;
    }
    const keeper = ball.holder ?? ball.receiver;
    const theirs = Boolean(keeper) && keeper.team !== me.team;
    const now = keeper ? `${theirs} ${me.id}` : this.before;
    if (now !== this.before) {
      this.before = now;
      this.swing = SWING;
    }
    const pitch = camera.usualPitch;
    if (theirs) {
      const { x, z } = keeper.position;
      if (this.swing || rests) camera.guide(dt, { x, y: CHEST, z }, this.swing ? 7 : 3);
    } else if (keeper) {
      if (this.swing) camera.guide(dt, hoop, 7, pitch);
    } else if (rests) camera.guide(dt, ball.shot ? hoop : ball.position, 3, pitch);
  }

  // element: the 3D picture. Returns a function that stops listening.
  listen(element) {
    const { court, camera } = this;
    this.element = element;
    const active = () => this.enabled && !court.paused;
    const handlers = [
      [window, 'keydown', (event) => {
        if (event.target?.closest?.('input, textarea, select, [contenteditable]')) return;
        const { code, repeat } = event;
        if (code in MOVE_KEYS) this.keys.add(code); // also during the countdown
        if (!active()) return;
        if (code.startsWith('Arrow') || code === 'Space') event.preventDefault();
        if (repeat) return;
        if (code === 'CapsLock') {
          this.walking = !this.walking;
          court.say(this.walking ? 'Walking (CapsLock to run)' : 'Running (hold Shift to sprint)');
        }
        if (code === 'Space') this.press();
        if (code === 'KeyF') this.trick();
        if (code === 'KeyX') this.changeHand();
        if (code === 'KeyC') court.stepBack();
        if (code === 'KeyE') this.pass();
        if (code === 'KeyQ') this.switchPlayer();
        if (code === 'KeyR') court.recallBall();
        if (code === 'KeyV') this.nextView();
      }],
      [window, 'keyup', (event) => {
        this.keys.delete(event.code);
        if (event.code !== 'Space' || !this.enabled) return;
        event.preventDefault();
        court.releaseShoot();
      }],
      [window, 'blur', () => { this.release(); this.drag = null; }],

      // The caught mouse. (mousedown, because pointerdown only tells about the
      // first of two buttons that are held together.)
      [document, 'pointerlockchange', () => this.mouseChanged()],
      [window, 'mousedown', (event) => { if (this.hasMouse && active()) this.mouseDown(event.button); }],
      [window, 'mouseup', (event) => { if (this.hasMouse && this.enabled && event.button === LEFT) court.releaseShoot(); }],
      [window, 'mousemove', (event) => {
        if (this.hasMouse && !court.paused) this.mouseMoved(event.movementX, event.movementY);
      }],
      [element, 'contextmenu', (event) => event.preventDefault()],

      // Drag to turn the camera. Only the finger (or mouse) that started it
      // counts: with one thumb on the joystick, both used to turn it.
      [element, 'pointerdown', (event) => {
        if (this.hasMouse) return;
        if (event.pointerType === 'mouse' && this.wantsMouse) this.catchMouse();
        if (active()) this.drag ??= { id: event.pointerId, x: event.clientX, y: event.clientY };
      }],
      [window, 'pointermove', (event) => {
        const { drag } = this;
        if (!drag || event.pointerId !== drag.id || !active()) return;
        camera.drag(event.clientX - drag.x, event.clientY - drag.y);
        drag.x = event.clientX;
        drag.y = event.clientY;
      }],
      ...['pointerup', 'pointercancel'].map((type) => [window, type, (event) => {
        if (event.pointerId === this.drag?.id) this.drag = null;
      }]),
      [element, 'wheel', (event) => {
        if (!active()) return;
        event.preventDefault();
        camera.zoom(event.deltaY);
      }, { passive: false }],
    ];
    for (const [target, type, handler, options] of handlers) target.addEventListener(type, handler, options);
    return () => {
      this.freeMouse();
      this.element = null;
      for (const [target, type, handler] of handlers) target.removeEventListener(type, handler);
    };
  }
}
