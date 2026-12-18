import assert from 'node:assert/strict';
import test from 'node:test';
import { CHALLENGES, createChallenge, getChallengeProgress, getChallengeShot, isAtShotSpot, recordChallengeShot } from '../src/features/court/courtChallenges.js';

test('free throws count both makes and misses and stop at five attempts', () => {
  let round = createChallenge('freeThrows', 1);
  const spot = getChallengeShot(round);
  for (const made of [true, false, false, true, true]) {
    assert.deepEqual(getChallengeShot(round), spot);
    round = recordChallengeShot(round, 1, made);
  }
  assert.deepEqual(getChallengeProgress(round), { count: 5, goal: 5, complete: true });
  assert.equal(round.makes, 3);
  assert.equal(getChallengeShot(round), null);
  assert.equal(recordChallengeShot(round, 1, true), round);
});

test('streak advances through three spots, resets on a miss and ignores results from other rounds', () => {
  let round = createChallenge('streak', 2);
  const spots = CHALLENGES.streak.spots;
  assert.equal(recordChallengeShot(round, 1, true), round);
  assert.equal(recordChallengeShot(round, null, true), round);
  assert.equal(getChallengeShot(round).position, spots[0]);
  round = recordChallengeShot(round, 2, true);
  assert.equal(getChallengeShot(round).position, spots[1]);
  round = recordChallengeShot(round, 2, false);
  for (const position of spots) {
    const shot = getChallengeShot(round);
    assert.equal(shot.position, position);
    assert.equal(isAtShotSpot(shot, position[0], position[2]), true);
    assert.equal(isAtShotSpot(shot, position[0] + shot.radius + 0.1, position[2]), false);
    round = recordChallengeShot(round, 2, true);
  }
  assert.equal(round.attempts, 5);
  assert.equal(getChallengeProgress(round).complete, true);
  assert.equal(getChallengeShot(round), null);
});
