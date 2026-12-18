export const CHALLENGES = {
  freeThrows: {
    name: 'Free Throws',
    goal: 5,
    description: 'Take five shots from the free-throw marker. Every make counts.',
    spots: [[0, 0, -14.25]],
  },
  streak: {
    name: 'Three-Spot Streak',
    goal: 3,
    description: 'Make one shot from each of three spots in a row. A miss sends you back to the first spot.',
    spots: [[-6.9, 0, -15.1], [0, 0, -11.4], [6.9, 0, -15.1]],
  },
};

export const SHOT_SPOT_RADIUS = 1.35;

export function getChallengeProgress(challenge) {
  const mode = CHALLENGES[challenge.kind];
  const count = challenge.kind === 'streak' ? challenge.streak : challenge.attempts;
  return { count, goal: mode.goal, complete: count >= mode.goal };
}

export function createChallenge(kind, round) {
  return { kind, round, attempts: 0, makes: 0, streak: 0, lastResult: null };
}

export function getChallengeShot(challenge) {
  if (!challenge || getChallengeProgress(challenge).complete) return null;
  return {
    round: challenge.round,
    position: CHALLENGES[challenge.kind].spots[challenge.kind === 'streak' ? challenge.streak : 0],
    radius: SHOT_SPOT_RADIUS,
  };
}

export function isAtShotSpot(spot, x, z) {
  return Boolean(spot && Math.hypot(x - spot.position[0], z - spot.position[2]) <= spot.radius);
}

export function recordChallengeShot(challenge, round, made) {
  if (!challenge || challenge.round !== round || getChallengeProgress(challenge).complete) return challenge;
  return {
    ...challenge,
    attempts: challenge.attempts + 1,
    makes: challenge.makes + Number(made),
    streak: made ? challenge.streak + 1 : 0,
    lastResult: made ? 'made' : 'missed',
  };
}
