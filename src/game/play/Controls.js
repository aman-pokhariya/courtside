// Keyboard, mouse and touch -> what your player and the camera should do.
const MOVE_KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyQ: 'turnLeft', KeyE: 'turnRight', ShiftLeft: 'sprint', ShiftRight: 'sprint',
};

export class Controls {
  constructor(court, camera) {
    this.court = court;
    this.camera = camera;
    this.keys = new Set();           // codes of the keys that are down
    this.joystick = { x: 0, y: 0, far: false }; // set by the touch joystick; far: pushed past the edge = sprint
    this.walking = false;            // CapsLock
    this.drag = null;                // { id, x, y } of the finger or mouse that turns the camera
    this.enabled = false;            // only during a game, not behind a menu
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
  }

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

  // To a teammate, or in defence: play another one.
  pass() {
    this.court.pass();
  }

  switchPlayer() {
    this.court.rules.switchPlayer?.();
  }

  nextView = () => {
    this.court.say(`Camera: ${this.camera.nextView(this.court.me)}`);
  };

  // Turns the wish of your player into a direction on the court.
  update(dt) {
    const { court, camera } = this;
    const { me } = court;
    if (!me) return;
    let [right, forward] = [0, 0];
    if (!court.locked && !court.paused) {
      // In a live game the camera turns by itself, and Q and E do something else.
      if (this.is('turnLeft') && !court.rules.live) camera.yaw += dt * 1.8;
      if (this.is('turnRight') && !court.rules.live) camera.yaw -= dt * 1.8;
      right = this.joystick.x + Number(this.is('right')) - Number(this.is('left'));
      forward = -this.joystick.y + Number(this.is('up')) - Number(this.is('down'));
    }
    const [sin, cos] = [Math.sin(camera.yaw), Math.cos(camera.yaw)];
    me.wish.x = cos * right - sin * forward;
    me.wish.z = -sin * right - cos * forward;
    me.wish.gear = this.is('sprint') || this.joystick.far ? 'sprint' : this.walking ? 'walk' : 'run';
  }

  // element: the 3D picture. Returns a function that stops listening.
  listen(element) {
    const { court, camera } = this;
    const active = () => this.enabled && !court.paused;
    const handlers = [
      [window, 'keydown', (event) => {
        if (!active() || event.target?.closest?.('input, textarea, select, [contenteditable]')) return;
        const { code, repeat } = event;
        if (code in MOVE_KEYS) this.keys.add(code);
        if (code.startsWith('Arrow') || code === 'Space') event.preventDefault();
        if (repeat) return;
        if (code === 'CapsLock') {
          this.walking = !this.walking;
          court.say(this.walking ? 'Walking (CapsLock to run)' : 'Running (hold Shift to sprint)');
        }
        if (code === 'Space') this.press();
        if (code === 'KeyF') this.trick();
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
      // Drag to turn the camera. Only the finger (or mouse) that started it
      // counts: with one thumb on the joystick, both used to turn it.
      [element, 'pointerdown', (event) => {
        if (active() && !this.drag) this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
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
    return () => { for (const [target, type, handler] of handlers) target.removeEventListener(type, handler); };
  }
}
