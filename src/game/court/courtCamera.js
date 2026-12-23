// Keep a tiny horizontal component at the poles so lookAt never loses its yaw.
// This covers 179.99 degrees vertically, including effectively straight up/down.
export const CAMERA_PITCH_LIMIT = Math.PI / 2 - 0.0001;
export const CAMERA_EYE_MIN = 0.55;
export const CAMERA_EYE_MAX = 16.4;
// Interior clearance from the auditorium walls (x=±30, z=±40).
export const CAMERA_ROOM_HALF_WIDTH = 29.4;
export const CAMERA_ROOM_HALF_LENGTH = 39.4;

export function clampCameraPitch(pitch) {
  return Math.max(-CAMERA_PITCH_LIMIT, Math.min(CAMERA_PITCH_LIMIT, pitch));
}

export function getOrbitPose(position, yaw, pitch, distance, jumpHeight, eye, target) {
  const elevation = clampCameraPitch(pitch);
  const focusY = 1.35 + jumpHeight * 0.5;
  const horizontalDistance = Math.cos(elevation) * distance;
  // At a ceiling-facing angle the eye would otherwise sit inside the avatar.
  const eyeDistance = elevation < 0 ? Math.max(1.15, horizontalDistance) : horizontalDistance;
  const orbitY = focusY + Math.sin(elevation) * distance;
  const eyeY = Math.max(CAMERA_EYE_MIN, Math.min(CAMERA_EYE_MAX, orbitY));
  eye.set(
    position.x + Math.sin(yaw) * eyeDistance,
    eyeY,
    position.z + Math.cos(yaw) * eyeDistance,
  );
  // Translate the aim along with the eye at floor/roof boundaries. Merely
  // clamping the eye while aiming at the player's head prevents looking up.
  target.set(
    position.x + Math.sin(yaw) * (eyeDistance - horizontalDistance),
    focusY + eyeY - orbitY,
    position.z + Math.cos(yaw) * (eyeDistance - horizontalDistance),
  );
  const boundedX = Math.max(-CAMERA_ROOM_HALF_WIDTH, Math.min(CAMERA_ROOM_HALF_WIDTH, eye.x));
  const boundedZ = Math.max(-CAMERA_ROOM_HALF_LENGTH, Math.min(CAMERA_ROOM_HALF_LENGTH, eye.z));
  target.x += boundedX - eye.x;
  target.z += boundedZ - eye.z;
  eye.x = boundedX;
  eye.z = boundedZ;
}
