// The camera behind the player: drag, zoom, four views, screen shake.
import { Vector3 } from 'three';
import { clampCameraPitch, getOrbitPose } from '../court/courtCamera.js';
import { live } from '../state/live.js';
import { clamp, wrapAngle } from './space.js';

const VIEWS = [
  { name: 'Follow Cam', pitch: 0.36, distance: 7.2 },
  { name: 'Broadcast Cam', pitch: 0.52, distance: 13.5, side: -1.35 },
  { name: 'Close Cam', pitch: 0.2, distance: 4.6 },
  { name: 'Sky Cam', pitch: 1.05, distance: 16.5 },
];

const HIGHEST = 15.5; // metres
const FOV = 50;       // degrees from top to bottom
const FOV_PORTRAIT = 62; // 3 on 3 on a phone held upright, or the teammates are out of the picture
const CENTRE = new Vector3(0, 0, 0);
const between = new Vector3();
const seen = new Vector3();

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
    this.eye = new Vector3(0, 4.5, 15);
    this.look = new Vector3(0, 1.4, 8);
    this.wantedEye = new Vector3();
    this.wantedLook = new Vector3();
  }

  drag(dx, dy) {
    this.yaw -= dx * 0.0065;
    this.pitch = clampCameraPitch(this.pitch + dy * 0.0045);
  }

  zoom(amount) {
    this.distance = clamp(this.distance + amount * 0.008, 3.2, 19);
  }

  // Behind the player, looking at a point.
  behind(position, target) {
    this.yaw = Math.atan2(position.x - target.x, position.z - target.z);
    this.pitch = VIEWS[this.view].pitch;
  }

  // Returns the name of the next view.
  nextView(player) {
    this.view = (this.view + 1) % VIEWS.length;
    const view = VIEWS[this.view];
    this.pitch = view.pitch;
    this.distance = view.distance;
    this.side = view.side ?? 0;
    if (view.side) this.yaw = player.yaw + Math.PI + view.side;
    return view.name;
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
  setLens(camera) {
    const isNarrow = Boolean(this.also) && this.wide > 1.3 && camera.aspect < 0.8;
    const fov = isNarrow ? FOV_PORTRAIT : FOV;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    return isNarrow ? 1.25 : 1;
  }

  update(dt, camera, player) {
    this.camera = camera;
    const { action, lift } = player;
    const further = this.setLens(camera);
    const position = this.centre(player);
    if (this.orbiting) {
      this.yaw += dt * 0.1;
      getOrbitPose(CENTRE, this.yaw, 0.14, this.orbitDistance, 0, this.eye, this.look);
      camera.position.copy(this.eye);
      camera.lookAt(this.look);
      return;
    }
    if (this.aim && Math.hypot(position.x - this.aim.x, position.z - this.aim.z) > 2) {
      const angle = Math.atan2(position.x - this.aim.x, position.z - this.aim.z) * (this.also ? 0.7 : 1) + this.side * 0.6;
      this.yaw += wrapAngle(angle - this.yaw) * (1 - Math.exp(-dt * 3));
    }
    const zoom = { charging: 0.88, queued: 0.88, layup: 0.84, dunking: 0.8 }[action] ?? 1;
    // Against others there is more to see. Not above the lamps of the arena, though.
    const distance = this.also ? Math.max(this.distance, Math.min(HIGHEST, this.distance * this.wide * further)) : this.distance * zoom;
    getOrbitPose(position, this.yaw, this.pitch, distance, this.also ? 0 : lift, this.wantedEye, this.wantedLook);
    const blend = 1 - Math.exp(-dt * 8.5);
    this.eye.lerp(this.wantedEye, blend);
    this.look.lerp(this.wantedLook, blend);
    camera.position.copy(this.eye);
    this.shake(dt, camera);
    camera.lookAt(this.look);
  }

  // "Trauma" fades by itself; the shaking grows with its square.
  shake(dt, camera) {
    const { trauma } = live.camera;
    if (trauma <= 0) return;
    live.camera.trauma = Math.max(0, trauma - dt * 1.5);
    if (!this.shakes) return;
    this.shakeTime += dt * 38;
    const [s, t] = [trauma * trauma * 0.32, this.shakeTime];
    camera.position.x += Math.sin(t * 1.1) * s;
    camera.position.y += Math.sin(t * 1.7 + 1.3) * s * 0.8;
    camera.position.z += Math.sin(t * 1.3 + 2.1) * s;
  }
}
