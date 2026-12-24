// Which parts of which recordings the game uses. Times are seconds in the
// recording. The numbers are the names of the recordings in the CMU library
// (subject_trial); see README.md.
export const MOVES = [
  // Run-up, right foot, left foot, jump, landing. The player is in the air
  // from 3.07 to 3.80 s and highest at 3.43 s.
  { name: 'layup', recording: '124_06', from: 2.0, to: 4.3, air: [3.07, 3.8] },
  // The same, but only the left foot jumps and the right knee goes up.
  { name: 'drive', recording: '124_06', from: 2.0, to: 4.3, air: [3.07, 3.8], knee: [2.84, 3.02, 3.5, 3.76] },
  // Straight up from two feet: blocks and rebounds.
  { name: 'jump', recording: '124_05', from: 2.7, to: 4.4, air: [3.2, 3.8] },
  // Defence: waiting low, and sliding sideways.
  { name: 'guard', recording: '102_28', from: 3.92, to: 4.14, bounce: true },
  { name: 'slideLeft', recording: '102_28', from: 4.6, to: 5.4, loop: true },
  { name: 'slideRight', recording: '102_28', from: 2.95, to: 3.75, loop: true },
];
