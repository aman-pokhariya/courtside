import { Vector3 } from 'three';

// The clock above the hoops of the arena while nobody plays.
export const RESTING_CLOCK = { main: '24', label: 'SHOT CLOCK' };

// Values that change every frame. React state would re-render 60 times a
// second, so per-frame data lives in this plain object instead. The court
// (play/Court.js) WRITES it; effects, venues and HUD code only READ it
// (except camera.trauma, which effects may add to for screen shake).
export const live = {
  ball: {
    position: new Vector3(0, 1, 8),
    velocity: new Vector3(),
    inFlight: false,      // true while a shot is in the air
    held: true,           // dribbling / in the hands
    onFire: false,        // 3+ makes in a row
  },
  // The player you control.
  player: {
    position: new Vector3(0, 0, 8),
    yaw: 0,
    speed: 0,
    heightM: 1.88,
  },
  players: [],            // everyone on the court (play/Player.js)
  // What the clock above the hoops of the arena shows (court/hoopClock.js):
  // main: the big digits, top: smaller ones above them, label: small text
  clock: RESTING_CLOCK,
  camera: {
    trauma: 0,            // 0..1; add to it for screen shake, it decays by itself
  },
  // Hoop rim positions for effects (copied from courtConfig.HOOPS)
  hoops: [],
  // Solid floor obstacles (hoop stanchions and poles), registered by the
  // venue's hoops. See court/obstacles.js.
  obstacles: [],
};

export function addTrauma(amount) {
  live.camera.trauma = Math.min(1, live.camera.trauma + amount);
}
