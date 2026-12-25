// What the keys do, or on a phone or tablet what the buttons do.
import { useCoarsePointer } from './TouchControls.jsx';

const KEYS = [
  ['Mouse', 'Look around. Click the court to start, Esc gives the mouse back (and pauses)'],
  ['Left button or Space, with the ball', 'Hold and let go to shoot: when the needle is in the green'],
  ['Right button or X, with the ball', 'Change hands: when they grab at one side, take the ball to the other'],
  ['Left button in defence', 'Take the ball: put the dot in the middle of the screen on it'],
  ['Right button or Space in defence', 'Jump: block a shot or grab a rebound'],
  ['F in defence', 'The same grab with a key (a miss leaves you off balance)'],
  ['W A S D / arrows', 'Move (relative to the camera)'],
  ['Shift', 'Sprint'],
  ['CapsLock', 'Walk / run toggle'],
  ['Shoot while running at the rim', 'Layup: finger roll, floater, euro step, reverse or power layup'],
  ['Shift + shoot near the rim', 'Dunk (players with a dunk rating of 55+)'],
  ['F', 'Fake a shot · keep the shoot button down to shoot after it'],
  ['C', 'Step back · steer to a side for a side step'],
  ['E in 3 on 3', 'Pass to the teammate with the thin ring (push toward somebody to choose them)'],
  ['Q in 3 on 3, defence', 'Play the teammate closest to the ball'],
  ['Mouse wheel', 'Closer or further away · Q and E also turn the camera (in the games on your own)'],
  ['V', 'Next view: follow, first person, close, broadcast, sky'],
  ['R', 'Recall a loose ball (in the games on your own)'],
  ['Esc / P', 'Pause'],
];

const BUTTONS = [
  ['Joystick', 'Move · slide past its edge to sprint'],
  ['SHOOT (hold, let go)', 'Shoot: let go when the needle is in the green'],
  ['SHOOT while running at the rim', 'Layup: finger roll, floater, euro step, reverse or power layup'],
  ['SHOOT while sprinting at the rim', 'Dunk (players with a dunk rating of 55+)'],
  ['FAKE', 'Fake a shot · hold SHOOT to shoot after it'],
  ['BACK', 'Step back · steer to a side for a side step'],
  ['HAND', 'Change hands: red means that somebody grabs at the ball now'],
  ['JUMP in defence', 'Block a shot or grab a rebound'],
  ['STEAL in defence', 'Grab at the ball (a miss leaves you off balance)'],
  ['PASS in 3 on 3', 'To the teammate with the thin ring (push toward somebody to choose them)'],
  ['SWAP in 3 on 3, defence', 'Play the teammate closest to the ball'],
  ['BALL', 'Get a loose ball back (in the games on your own)'],
  ['Drag the picture', 'Rotate the camera · the camera button changes the view (first person too)'],
];

export default function ControlsList() {
  const rows = useCoarsePointer() ? BUTTONS : KEYS;
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {rows.map(([key, text]) => (
        <li key={key} className="flex items-start justify-between gap-4 rounded-xl bg-white/5 px-3 py-2">
          <span className="font-mono text-xs font-bold text-gold">{key}</span>
          <span className="text-right text-ink-300">{text}</span>
        </li>
      ))}
    </ul>
  );
}
