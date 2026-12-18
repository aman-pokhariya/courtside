import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceDribblePhase, createDribbleSample, PLAY_BALL_RADIUS, sampleDribble } from '../src/features/court/dribbleMotion.js';

test('the playable ball touches the floor once per bounce without sinking through it', () => {
  const pose = createDribbleSample();

  for (const [speed, floorPhase] of [[0, 0.48], [4.3, 0.49], [8.6, 0.50]]) {
    const top = sampleDribble(pose, 0, speed).ball.y;
    let floorContacts = 0;
    for (let tick = 0; tick < 100; tick++) {
      const height = sampleDribble(pose, tick / 100, speed).ball.y;
      assert.ok(height >= PLAY_BALL_RADIUS && height <= top);
      if (Math.abs(height - PLAY_BALL_RADIUS) < 1e-8) floorContacts++;
    }
    assert.equal(floorContacts, 1);
    sampleDribble(pose, floorPhase, speed);
    assert.ok(Math.abs(pose.ball.y - PLAY_BALL_RADIUS) < 1e-8);
    assert.ok(pose.palm.y > 0.7, 'the wrist should not follow the ball all the way to the floor');
  }
});

test('the palm stays above the ball and meets it during the push', () => {
  const pose = createDribbleSample();
  for (const speed of [0, 2.45, 5.4, 8.6]) {
    const side = -1;
    for (let tick = 0; tick < 200; tick++) {
      sampleDribble(pose, tick / 200, speed, side);
      assert.ok(pose.ball.x < 0 && pose.palm.x < 0);
      assert.ok(pose.ball.z > 0 && pose.palm.z > 0);
      assert.ok(pose.palm.y >= pose.ball.y + PLAY_BALL_RADIUS - 1e-8);
      if (pose.inContact) {
        assert.equal(pose.palm.x, pose.ball.x);
        assert.equal(pose.palm.z, pose.ball.z);
        assert.ok(Math.abs(pose.palm.y - pose.ball.y - PLAY_BALL_RADIUS) < 1e-8);
      }
      assert.ok(pose.dip >= 0 && pose.dip <= 1);
    }
  }
});

test('dribble cadence is frame-rate independent and the cycle loops continuously', () => {
  for (const speed of [0, 2.45, 8.6]) {
    let phase = 0;
    for (let tick = 0; tick < 120; tick++) phase = advanceDribblePhase(phase, 1 / 60, speed);
    assert.ok(Math.abs(phase - advanceDribblePhase(0, 2, speed)) < 1e-10);

    const initial = sampleDribble(createDribbleSample(), 0, speed);
    const end = sampleDribble(createDribbleSample(), 0.999999, speed);
    assert.ok(initial.ball.distanceTo(end.ball) < 1e-5);
    assert.ok(initial.palm.distanceTo(end.palm) < 1e-5);
    assert.ok(Math.abs(initial.dip - end.dip) < 1e-5);
  }
});
