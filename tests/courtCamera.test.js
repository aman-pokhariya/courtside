import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { CAMERA_EYE_MAX, CAMERA_EYE_MIN, CAMERA_PITCH_LIMIT, CAMERA_ROOM_HALF_WIDTH, CAMERA_ROOM_HALF_LENGTH, clampCameraPitch, getOrbitPose } from '../src/game/court/courtCamera.js';
import { besidePicture } from '../src/game/play/FollowCamera.js';

test('camera can look directly up and down without entering the floor or roof', () => {
  const eye = new Vector3(), target = new Vector3(), camera = new PerspectiveCamera();
  for (const pitch of [-CAMERA_PITCH_LIMIT, -1.2, -0.5, 0, 0.38, 1.2, CAMERA_PITCH_LIMIT]) {
    for (const distance of [3.8, 7.4, 19]) {
      for (const yaw of [0, Math.PI / 2, Math.PI, Math.PI * 2, -8]) {
        getOrbitPose(new Vector3(8, 0, -12), yaw, pitch, distance, 0.44, eye, target);
        assert.ok(eye.y >= CAMERA_EYE_MIN && eye.y <= CAMERA_EYE_MAX);
        if (pitch < 0) assert.ok(Math.hypot(eye.x - 8, eye.z + 12) >= 1.15 - 1e-9, 'upward view stays outside avatar');
        const direction = target.clone().sub(eye).normalize();
        assert.ok(Math.abs(direction.y + Math.sin(pitch)) < 1e-9, 'floor clearance must preserve aim');
        camera.position.copy(eye); camera.lookAt(target);
        assert.ok(camera.quaternion.toArray().every(Number.isFinite));
        assert.ok(camera.getWorldDirection(new Vector3()).dot(direction) > 0.999999);
      }
    }
  }
});

test('camera poles stay stable and full horizontal orbit wraps continuously', () => {
  assert.equal(clampCameraPitch(-100), -CAMERA_PITCH_LIMIT);
  assert.equal(clampCameraPitch(100), CAMERA_PITCH_LIMIT);
  const firstEye = new Vector3(), firstTarget = new Vector3(), nextEye = new Vector3(), nextTarget = new Vector3();
  for (const pitch of [-CAMERA_PITCH_LIMIT, 0.38, CAMERA_PITCH_LIMIT]) {
    getOrbitPose(new Vector3(), 0, pitch, 19, 0, firstEye, firstTarget);
    getOrbitPose(new Vector3(), Math.PI * 2, pitch, 19, 0, nextEye, nextTarget);
    assert.ok(firstEye.distanceTo(nextEye) < 1e-10);
    assert.ok(firstTarget.distanceTo(nextTarget) < 1e-10);
    assert.ok(firstEye.distanceTo(firstTarget) > 0.1);
  }
});

test('zoomed orbit at the court perimeter stays inside auditorium walls without changing aim', () => {
  const eye = new Vector3(), target = new Vector3();
  for (const x of [-14, 14]) for (const z of [-24.2, 24.2]) {
    for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.2) {
      getOrbitPose(new Vector3(x, 0, z), yaw, -0.1, 19, 0, eye, target);
      assert.ok(Math.abs(eye.x) <= CAMERA_ROOM_HALF_WIDTH);
      assert.ok(Math.abs(eye.z) <= CAMERA_ROOM_HALF_LENGTH);
      const direction = target.clone().sub(eye).normalize();
      assert.ok(Math.abs(direction.x + Math.sin(yaw) * Math.cos(-0.1)) < 1e-9);
      assert.ok(Math.abs(direction.z + Math.cos(yaw) * Math.cos(-0.1)) < 1e-9);
    }
  }
});

test('teammates outside the picture get a mark on the right side of the screen', () => {
  const camera = new PerspectiveCamera(62, 390 / 844, 0.1, 220); // a phone held upright
  camera.position.set(0, 5, 2);
  camera.lookAt(0, 1.4, -8);
  camera.updateMatrixWorld();
  assert.equal(besidePicture(camera, { x: 0, z: -9 }), null);
  assert.equal(besidePicture(camera, { x: 1, z: -12 }), null);
  const left = besidePicture(camera, { x: -7.3, z: -12.4 });
  const right = besidePicture(camera, { x: 7.3, z: -12.4 });
  assert.deepEqual([left.side, right.side], [-1, 1]);
  assert.ok(left.down > 0.2 && left.down < 0.6, `${left.down}`);
  // Behind the camera, still on the correct side.
  assert.equal(besidePicture(camera, { x: -2, z: 6 }).side, -1);
  assert.equal(besidePicture(camera, { x: 2, z: 6 }).side, 1);
});
