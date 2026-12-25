// The numbers that decide how the game feels. Metres, seconds, m/s.
export const WALK_SPEED = 2.45;
export const RUN_SPEED = 5.2;     // default pace
export const SPRINT_SPEED = 8.4;  // hold Shift
export const SLIDE_SPEED = 4.4;   // defence: sideways, facing the ball
export const SLIDE_RECORDED = 3;  // how fast the recorded player slides (scripts/motion)
export const ACCEL = 11.5;
export const DECEL = 14.0;
export const GRAVITY = 15.5;
export const PLAYER_RADIUS = 0.3;
export const BODY_GAP = 0.66;     // two players can't get closer than this
export const CELEBRATION_SECONDS = 1.9;
export const BURST_SECONDS = 0.55;       // quicker after changing hands

// Where a loose ball bounces back: this far outside the area players can
// walk in, so a ball resting at the edge (even in a corner) is always within
// reach (it used to stop up to 1.6 m beyond it, out of reach).
export const BEYOND = 0.7;
export const PICK_UP_REACH = 1.1;
export const PICK_UP_HEIGHT = 1.6;
// Against others the ball can also be taken out of the air, above the head.
export const CATCH_REACH = 0.95;
export const CATCH_HEIGHT = 2.1;       // standing, on a 1.88 m body
export const CATCH_HEIGHT_UP = 2.46;   // jumping, plus the height of the jump
