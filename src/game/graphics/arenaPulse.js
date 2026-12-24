import * as THREE from 'three';

// Shared "arena mood": how much the LED boards should flash, in what colour,
// and how excited the crowd is. Game events write it (see venues/arena/arenaRig.jsx's
// useArenaEvents); the hoops, LED boards, light beams and crowd read it
// every frame. A plain object, so changing it never re-renders React.
export const arenaPulse = {
  flash: 0,                          // 0..1, decays every frame
  color: new THREE.Color('#ffb703'), // colour of the current flash
  fire: false,                       // a player is "on fire"
  cheer: 0,                          // 0..1 crowd excitement burst
  hype: 0.35,                        // 0..1 background crowd level
  groan: 0,                          // 0..1 "so close!" after a miss
  focus: new THREE.Vector3(0, 1, -12), // what the crowd is looking at: the ball
  watched: new THREE.Vector3(0, -99, 0), // what the camera is looking at: nobody may hide it
  lastMakeHoop: null,                // 'north' | 'south'
};
