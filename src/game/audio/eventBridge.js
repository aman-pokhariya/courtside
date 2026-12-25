// Connects game events to sounds. The game code announces what happened
// (state/events.js) and this file decides what it sounds like: swishes,
// clanks, crowd cheers and groans, the buzzer, the announcer...
// Call installAudioEventBridge() once when the app starts.
import { gameEvents } from '../state/events.js';
import { sfx } from './sfx.js';

const BASE_HYPE = 0.3;
let uninstall = null;
let hype = BASE_HYPE;
let lastSwishAt = -Infinity;

const pick = (lines) => lines[Math.floor(Math.random() * lines.length)];
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// A made shot may arrive as both 'net:swish' and 'shot:result': play one swish.
function swishOnce() {
  const t = nowMs();
  if (t - lastSwishAt < 300) return;
  lastSwishAt = t;
  sfx.swish();
}

function setHype(level) {
  hype = Math.max(0.12, Math.min(1, level));
  sfx.setHype(hype);
}

function onShotResult(shot) {
  const points = shot.points ?? 2;
  if (!shot.made && shot.yours === false) {
    // The others missed: good news for the home fans.
    setTimeout(() => sfx.cheer(0.2), 160);
    setHype(hype + 0.03);
    return;
  }
  if (!shot.made) {
    setTimeout(() => sfx.groan(), 160);
    setHype(hype - 0.08);
    return;
  }
  setHype(hype + 0.08 + points * 0.03 + (shot.deep ? 0.1 : 0));
  if (shot.zone === 'dunk') return; // the 'dunk' event already did the slam + cheer

  if (shot.swish) swishOnce();
  else {
    sfx.rim(0.45); // rattled around and in
    setTimeout(swishOnce, 90);
  }
  // Home fans don't cheer much for the others.
  const level = Math.min(1, 0.35 + (points - 2) * 0.2 + (shot.deep ? 0.25 : 0)
    + Math.min(0.3, (shot.streak ?? 0) * 0.06) + (shot.perfect ? 0.1 : 0)) * (shot.yours === false ? 0.6 : 1);
  setTimeout(() => sfx.cheer(level), 120);

  // The announcer speaks on big moments only, so it never gets annoying.
  if (shot.deep) sfx.announce(pick(['From downtown!', 'Way downtown!', 'Deep... got it!']));
  else if (shot.streak === 2 && !shot.onFire) sfx.announce(pick(['Getting hot!', 'Two in a row!']));
  else if (points >= 3 && Math.random() < 0.35) sfx.announce(pick(['Bang!', 'Count it!', 'Splash!']));
  else if (shot.swish && Math.random() < 0.15) sfx.announce('Nothing but net!');
}

function onDunk(dunk) {
  const home = dunk.yours !== false;
  sfx.dunk(dunk.power ?? 1);
  setHype(hype + (home ? 0.2 : 0.05));
  if (dunk.shatter) {
    setTimeout(() => sfx.glassShatter(), 40);
    setTimeout(() => sfx.cheer(home ? 1 : 0.6), 200);
    sfx.announce('Glass shattered!', true);
  } else {
    setTimeout(() => sfx.cheer(home ? 0.85 : 0.4), 150);
    if (Math.random() < 0.6) sfx.announce(pick(['Slam dunk!', 'Throw it down!', 'Monster jam!']));
  }
}

export function installAudioEventBridge() {
  if (uninstall) return uninstall;
  const offs = [
    gameEvents.on('shot:result', onShotResult),
    gameEvents.on('shot:release', (release) => {
      if (release.grade === 'perfect' && release.mine) sfx.perfectRelease();
    }),
    gameEvents.on('shot:leave', () => sfx.release()),
    gameEvents.on('ball:dribble', ({ strength }) => sfx.dribble(strength)),
    gameEvents.on('dribble:cross', ({ mine }) => { if (mine || Math.random() < 0.3) sfx.shoeSqueak(); }),
    gameEvents.on('shoe:squeak', () => sfx.shoeSqueak()),
    gameEvents.on('rim:hit', (hit) => sfx.rim(hit.strength ?? 0.7)),
    gameEvents.on('backboard:hit', (hit) => sfx.backboard(hit.strength ?? 0.7)),
    gameEvents.on('ball:bounce', (hit) => sfx.bounce(hit.strength ?? 0.6)),
    gameEvents.on('net:swish', swishOnce),
    gameEvents.on('dunk', onDunk),
    gameEvents.on('fire:start', () => {
      sfx.onFire();
      setHype(1);
      setTimeout(() => sfx.announce(pick(['Red hot!', "He's on a heater!", "Can't miss!"]), true), 350);
    }),
    gameEvents.on('fire:end', () => setHype(hype - 0.2)),
    gameEvents.on('celebrate', (celebration) => {
      // Iverson's ear-cup asks the crowd for more noise. The crowd answers.
      sfx.cheer(celebration.celebration === 'ear-cup' ? 0.95 : 0.35);
    }),
    gameEvents.on('game:countdown', ({ value }) => sfx.countdown(value)),
    gameEvents.on('game:start', () => {
      sfx.whistle();
      setHype(0.45);
    }),
    gameEvents.on('game:tick', ({ secondsLeft }) => {
      if (secondsLeft > 0 && secondsLeft <= 5) sfx.tick(secondsLeft <= 3);
    }),
    gameEvents.on('game:buzzer', () => sfx.buzzer()),
    gameEvents.on('match:call', ({ kind }) => {
      if (kind === 'letter') setTimeout(() => sfx.groan(), 250);
      if (kind === 'their-letter') setTimeout(() => sfx.cheer(0.7), 250);
      if (kind === 'steal' || kind === 'block') {
        sfx.bounce(1); // the slap
        setTimeout(() => sfx.cheer(kind === 'block' ? 0.9 : 0.6), 80);
        if (Math.random() < 0.6) sfx.announce(kind === 'block' ? pick(['Blocked!', 'Get that out of here!', 'Not today!']) : pick(['Stolen!', 'Picked clean!']));
      }
      if (kind === 'clock') sfx.buzzer();
      if (kind === 'whistle' || kind === 'their-whistle') {
        sfx.whistle();
        setTimeout(() => (kind === 'whistle' ? sfx.cheer(0.4) : sfx.groan()), 350);
      }
      if (kind === 'their-steal' || kind === 'their-block') {
        sfx.bounce(1);
        setTimeout(() => sfx.groan(), 120);
      }
    }),
    gameEvents.on('game:over', (result) => {
      setTimeout(() => {
        sfx.cheer(result.newRecord || result.won ? 1 : 0.45);
        if (result.newRecord) sfx.announce('New record!', true);
      }, 700);
    }),
    gameEvents.on('crowd:hype', ({ level }) => setHype(level ?? BASE_HYPE)),
    gameEvents.on('ui:hover', () => sfx.uiHover()),
    gameEvents.on('ui:select', () => sfx.uiSelect()),
    gameEvents.on('ui:back', () => sfx.uiBack()),
  ];
  // The crowd slowly calms down between big moments.
  const calm = setInterval(() => {
    hype += (BASE_HYPE - hype) * 0.08;
    sfx.setHype(hype);
  }, 1000);
  calm.unref?.();
  uninstall = () => {
    offs.forEach((off) => off());
    clearInterval(calm);
    uninstall = null;
  };
  return uninstall;
}
