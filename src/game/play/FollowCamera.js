// The camera: four views from outside and one through the eyes of your player.
//
// Who turns it?
//   - the mouse, once the game has caught it (Controls.js). The close views then
//     look over the right shoulder, so the dot in the middle of the picture never
//     points at your own back
//   - a finger that drags the picture
//   - else it follows by itself: behind the player, with the hoop (and the ball) in view
import { Vector3 } from 'three';
import { clampCameraPitch, getOrbitPose, roomBehind, viewDirection } from '../court/courtCamera.js';
import { PLAYER_START } from '../court/courtConfig.js';
import { live } from '../state/live.js';
import { clamp, smooth, toWorld, wrapAngle } from './space.js';
import { VIEWS } from './views.js';

const HIGHEST = 15.5; // metres
const FOV = 50;       // degrees from top to bottom
const FOV_PORTRAIT = 62; // 3 on 3 on a phone held upright, or the teammates are out of the picture
// On a phone held upright the buttons, the shot meter and the hint against others
// need the same number of pixels on every screen. On a shorter one the camera
// looks further down, so the player is still above them. [width / height, radians]
const SHORT_PHONE = { from: 0.47, to: 0.64, down: 0.9 };
const FOV_EYES = 72;
const FOV_EYES_PORTRAIT = 86;
// Closer than this nothing is drawn. Your own arms come very near to your eyes.
const NEAR = 0.1;
const NEAR_EYES = 0.04;
const SHOULDER = { right: 0.62, up: 1.7, pitch: 0.2 };
const EYES = new Vector3(0, 0.09, 0.1); // from the joint of the head
// In a shot the hands and the ball go up right in front of the face, closer than
// a camera can see: they were cut open. So the eyes move to the top of the head
// until the shot is over. (metres from the joint of the head; seconds)
const ABOVE = { up: 0.32, back: 0.14, there: 0.2, down: 0.6 };
const HANDS_UP = new Set(['shooting', 'lowering', 'faking', 'layup', 'dunking', 'jumping']);
const HEAD = new Vector3(0, 1.62, 0.06);
const [LOWEST_LOOK, HIGHEST_LOOK] = [-1.1, 1.35]; // radians, up and down
const MOUSE = 0.0022;    // radians per pixel
const FASTEST_HELP = 5.5; // radians per second
const LOOKED_ROUND = 1.5; // seconds after the last move of the mouse: from outside it follows by itself again
const CHANGE_SECONDS = 0.32;
const CENTRE = new Vector3(0, 0, 0);
const between = new Vector3();
const seen = new Vector3();
const eyes = new Vector3();

// Where the camera would have to turn to see somebody: side -1 (left) or 1, and
// how far down the screen they are (0 = top, 1 = bottom). Null: they are in the picture.
export function besidePicture(camera, { x, z }) {
  seen.set(x, 1.2, z).applyMatrix4(camera.matrixWorldInverse);
  const half = Math.tan((camera.fov * Math.PI) / 360); // of the picture, 1 m away
  const away = Math.max(0.5, -seen.z);
  if (seen.z < 0 && Math.abs(seen.x) < away * half * camera.aspect * 0.97) return null;
  return { side: seen.x < 0 ? -1 : 1, down: clamp(0.5 - seen.y / (away * half * 2), 0, 1) };
}

export class FollowCamera {
  constructor() {
    this.camera = null;        // the one of the 3D scene
    this.yaw = 0;
    this.pitch = VIEWS[0].pitch;
    this.distance = VIEWS[0].distance;
    this.view = 0;
    this.shakes = true;
    this.orbiting = false;     // slowly round centre court, behind the mode menu
    this.orbitDistance = 5.2;
    this.aim = null;           // a point that stays behind the player, or null: you turn the camera
    this.also = null;          // another point to keep in the picture (the ball)
    this.wide = 1.18;          // ... and how much further away the camera is then
    this.side = 0;             // how far to the side the view is, with `aim`
    this.shakeTime = 0;
    this.eye = new Vector3(0, 4.5, PLAYER_START[2] + 7);
    this.look = new Vector3(0, 1.4, PLAYER_START[2]);
    this.wantedEye = new Vector3();
    this.wantedLook = new Vector3();

    // Turned by the mouse
    this.held = false;         // the mouse is caught
    this.still = false;        // the game is paused: the view doesn't turn by itself
    this.mouseSpeed = 1;
    this.rest = 9;             // seconds since the mouse (or a finger) turned the view
    this.kind = 'outside';     // 'outside' | 'shoulder' | 'eyes'
    this.shown = null;         // the player it was behind in the last picture
    this.change = 1;           // 0..1: on the way from one kind or player to the next
    this.fromEye = new Vector3();
    this.fromLook = new Vector3();
    this.anchor = new Vector3(); // the player, a little smoother
    this.head = HEAD.clone();
    this.above = 0;            // 0..1: how far the eyes are on their way up
    this.focus = new Vector3(); // the shoulder or the eyes: the view turns round this point
    this.way = new Vector3(0, 0, -1);
    this.back = 5;             // metres behind the shoulder
    this.sight = null;         // { eye, way }: where the dot in the middle points, or null
  }

  get isEyes() {
    return VIEWS[this.view].id === 'eyes';
  }

  // You turn the view yourself: over the shoulder or through the eyes. The other
  // views follow the player, and the mouse only turns them for a moment.
  get isFree() {
    const { id, shoulder } = VIEWS[this.view];
    return id === 'eyes' || (this.held && Boolean(shoulder));
  }

  // A finger, or a mouse that isn't caught
  drag(dx, dy) {
    this.rest = 0;
    this.yaw -= dx * 0.0065;
    this.pitch = clampCameraPitch(this.pitch + dy * 0.0045);
  }

  // The caught mouse
  turn(dx, dy) {
    const speed = MOUSE * this.mouseSpeed;
    this.rest = 0;
    this.yaw -= dx * speed;
    this.pitch = clamp(this.pitch + dy * speed, LOWEST_LOOK, HIGHEST_LOOK);
  }

  zoom(amount) {
    this.distance = clamp(this.distance + amount * 0.008, 3.2, 19);
  }

  // The mouse is caught or let go.
  hold(on) {
    if (this.held === on) return;
    this.held = on;
    this.pitch = this.usualPitch;
  }

  get usualPitch() {
    const { shoulder, pitch } = VIEWS[this.view];
    return this.held && shoulder ? SHOULDER.pitch : pitch;
  }

  // Behind the player, looking at a point.
  behind(position, target) {
    this.yaw = Math.atan2(position.x - target.x, position.z - target.z);
    this.pitch = this.usualPitch;
  }

  setView(id) {
    const at = VIEWS.findIndex((view) => view.id === id);
    if (at < 0 || at === this.view) return;
    this.view = at;
    const { distance, side = 0 } = VIEWS[at];
    Object.assign(this, { distance, side, pitch: this.usualPitch });
  }

  // Returns the next view.
  nextView(player) {
    const view = VIEWS[(this.view + 1) % VIEWS.length];
    this.setView(view.id);
    if (view.side) this.yaw = player.yaw + Math.PI + view.side;
    return view;
  }

  // Turns toward a point. rate: how quickly. pitch: how far down it looks, left
  // out: exactly at the point
  guide(dt, point, rate, pitch = null) {
    const { focus } = this;
    const [dx, dz] = [focus.x - point.x, focus.z - point.z];
    const flat = Math.hypot(dx, dz);
    if (flat < 0.4) return;
    const share = 1 - Math.exp(-dt * rate);
    const most = FASTEST_HELP * dt;
    this.yaw += clamp(wrapAngle(Math.atan2(dx, dz) - this.yaw) * share, -most, most);
    const down = pitch ?? clamp(Math.atan2(focus.y - point.y, flat), -0.5, 0.75);
    this.pitch += clamp((down - this.pitch) * share, -most, most);
  }

  // Looks at the player, or at a point between them and the ball.
  centre({ position }) {
    const { also } = this;
    if (!also) return position;
    const [dx, dz] = [also.x - position.x, also.z - position.z];
    const share = Math.min(0.45, 2.6 / (Math.hypot(dx, dz) || 1));
    return between.set(position.x + dx * share, 0, position.z + dz * share);
  }

  // Is this a phone held upright, and are there teammates to see?
  setLens(camera, kind) {
    const isUpright = camera.aspect < 0.8;
    const isNarrow = kind === 'outside' && Boolean(this.also) && this.wide > 1.3 && isUpright;
    const fov = kind === 'eyes' ? (isUpright ? FOV_EYES_PORTRAIT : FOV_EYES) : isNarrow ? FOV_PORTRAIT : FOV;
    const near = kind === 'eyes' ? NEAR_EYES : NEAR;
    if (camera.fov !== fov || camera.near !== near) {
      Object.assign(camera, { fov, near });
      camera.updateProjectionMatrix();
    }
    return isNarrow ? 1.25 : 1;
  }

  // mine: it's your own player (in H-O-R-S-E you also watch the other one)
  update(dt, camera, player, mine = true) {
    this.camera = camera;
    this.rest += dt;
    const view = VIEWS[this.view];
    const kind = this.orbiting ? 'outside' : this.isEyes && mine ? 'eyes' : this.held && (view.shoulder || this.isEyes) ? 'shoulder' : 'outside';
    if (kind !== this.kind || player !== this.shown) this.startChange(kind, player);
    const further = this.setLens(camera, kind);
    if (this.orbiting) {
      this.sight = null;
      this.yaw += dt * 0.1;
      getOrbitPose(CENTRE, this.yaw, 0.14, this.orbitDistance, 0, this.eye, this.look);
      camera.position.copy(this.eye);
      camera.lookAt(this.look);
      return;
    }
    if (kind === 'eyes') this.throughEyes(dt, player);
    else if (kind === 'shoulder') this.overShoulder(dt, player, view.shoulder ? view : VIEWS[0]);
    else this.fromOutside(dt, player, further);
    if (kind !== 'outside' && this.change < 1) {
      this.change = Math.min(1, this.change + dt / CHANGE_SECONDS);
      const share = smooth(this.change);
      this.eye.lerpVectors(this.fromEye, this.eye, share);
      this.look.lerpVectors(this.fromLook, this.look, share);
    }
    camera.position.copy(this.eye);
    this.shake(dt, camera, kind === 'eyes' ? 0.35 : 1);
    camera.lookAt(this.look);
    this.sight = this.held && kind !== 'outside' ? { eye: camera.position, way: this.way } : null;
  }

  startChange(kind, player) {
    this.change = 0;
    this.fromEye.copy(this.eye);
    // As far away as the point the next kind looks at.
    this.fromLook.copy(this.look).sub(this.eye).setLength(4).add(this.eye);
    this.kind = kind;
    this.shown = player;
    this.anchor.set(player.position.x, 0, player.position.z);
    this.head.copy(HEAD);
  }

  // It follows by itself, as far as nobody turns it.
  fromOutside(dt, player, further) {
    const { action, lift } = player;
    const position = this.centre(player);
    const follows = this.aim && !this.still && (!this.held || this.rest > LOOKED_ROUND);
    // The mouse can also tilt it: back to the usual angle.
    if (follows && this.held) this.pitch += (this.usualPitch - this.pitch) * (1 - Math.exp(-dt * 3));
    if (follows && Math.hypot(position.x - this.aim.x, position.z - this.aim.z) > 2) {
      const angle = Math.atan2(position.x - this.aim.x, position.z - this.aim.z) * (this.also ? 0.7 : 1) + this.side * 0.6;
      this.yaw += wrapAngle(angle - this.yaw) * (1 - Math.exp(-dt * 3));
    }
    const zoom = { charging: 0.88, queued: 0.88, layup: 0.84, dunking: 0.8 }[action] ?? 1;
    // Against others there is more to see. Not above the lamps of the arena, though.
    const distance = this.also ? Math.max(this.distance, Math.min(HIGHEST, this.distance * this.wide * further)) : this.distance * zoom;
    getOrbitPose(position, this.yaw, this.pitch, distance, this.also ? 0 : lift, this.wantedEye, this.wantedLook);
    const { aspect } = this.camera;
    if (this.also && aspect > SHORT_PHONE.from && aspect < SHORT_PHONE.to) this.wantedLook.y -= distance * (aspect - SHORT_PHONE.from) * SHORT_PHONE.down;
    const blend = 1 - Math.exp(-dt * 8.5);
    this.eye.lerp(this.wantedEye, blend);
    this.look.lerp(this.wantedLook, blend);
    this.focus.set(player.position.x, 1.6, player.position.z);
  }

  overShoulder(dt, player, view) {
    const { anchor, focus, way } = this;
    const quick = 1 - Math.exp(-dt * 14);
    anchor.x += (player.position.x - anchor.x) * quick;
    anchor.z += (player.position.z - anchor.z) * quick;
    anchor.y += (player.lift * 0.6 - anchor.y) * quick;
    focus.set(anchor.x + Math.cos(this.yaw) * SHOULDER.right, anchor.y + SHOULDER.up * player.heightScale, anchor.z - Math.sin(this.yaw) * SHOULDER.right);
    viewDirection(this.yaw, this.pitch, way);
    const room = roomBehind(focus, way, view.shoulder * (this.distance / view.distance), live.obstacles);
    this.back += (room - this.back) * (1 - Math.exp(-dt * (room < this.back ? 22 : 4)));
    this.eye.copy(focus).addScaledVector(way, -Math.min(room, this.back));
    this.look.copy(this.eye).addScaledVector(way, 4);
  }

  // The body moves the head a little; not all of that belongs in the picture.
  throughEyes(dt, player) {
    const { head, way, eye } = this;
    const { action, celebration, heightScale } = player;
    head.lerp(player.motion.view.head, 1 - Math.exp(-dt * (action === 'free' ? 8 : 20)));
    this.above = clamp(this.above + (HANDS_UP.has(action) || celebration.active ? dt / ABOVE.there : -dt / ABOVE.down), 0, 1);
    const above = smooth(this.above);
    toWorld(eye, eyes.copy(head).addScaledVector(EYES, 1 - above), player);
    const back = ABOVE.back * above * heightScale;
    eye.set(eye.x + Math.sin(this.yaw) * back, eye.y + ABOVE.up * above * heightScale, eye.z + Math.cos(this.yaw) * back);
    viewDirection(this.yaw, this.pitch, way);
    this.focus.copy(this.eye);
    this.look.copy(this.eye).addScaledVector(way, 4);
  }

  // "Trauma" fades by itself; the shaking grows with its square.
  shake(dt, camera, strength = 1) {
    const { trauma } = live.camera;
    if (trauma <= 0) return;
    live.camera.trauma = Math.max(0, trauma - dt * 1.5);
    if (!this.shakes) return;
    this.shakeTime += dt * 38;
    const [s, t] = [trauma * trauma * 0.32 * strength, this.shakeTime];
    camera.position.x += Math.sin(t * 1.1) * s;
    camera.position.y += Math.sin(t * 1.7 + 1.3) * s * 0.8;
    camera.position.z += Math.sin(t * 1.3 + 2.1) * s;
  }
}
