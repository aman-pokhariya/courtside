// The five views of the camera (play/FollowCamera.js), in the order of the V key.
// pitch: radians down, distance: metres away from the player.
// shoulder: metres behind the player while the mouse turns the view
export const VIEWS = [
  { id: 'follow', name: 'Follow Cam', pitch: 0.36, distance: 7.2, shoulder: 5 },
  { id: 'eyes', name: 'First Person', pitch: 0.3, distance: 7.2 },
  { id: 'close', name: 'Close Cam', pitch: 0.2, distance: 4.6, shoulder: 3 },
  { id: 'broadcast', name: 'Broadcast Cam', pitch: 0.52, distance: 13.5, side: -1.35 },
  { id: 'sky', name: 'Sky Cam', pitch: 1.05, distance: 16.5 },
];
