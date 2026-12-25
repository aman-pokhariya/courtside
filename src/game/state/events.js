// A tiny publish/subscribe "event bus". Game code announces what happened
// (gameEvents.emit('shot:result', {...})) and the sound, effects and HUD code
// listen (gameEvents.on('shot:result', handler)). Nobody needs to import anybody
// else, which keeps each part of the game independent.
//
// EVENT CATALOGUE (payload fields in braces; positions are plain {x, y, z} in metres)
//   'shot:charge'     { characterId }                    shot meter started
//   'shot:release'    { power, grade, mine, position }   grade: 'perfect' | 'good' | 'early' | 'late'; mine: by your player
//   'shot:result'     { made, points, swish, perfect, deep, zone, distance, streak, onFire, position, characterId, yours }
//                     zone: 'paint' | 'mid' | 'three' | 'deep' | 'dunk' | 'free' (free throw)
//                     callout: false = no big text, points: undefined = this mode has none
//                     yours: false = by the other team (also in 'dunk')
//   'shot:leave'      {}                                 the ball left the hand
//   'ball:dribble'    { strength }                       one bounce of the dribble
//   'dribble:cross'   { mine }                           a crossover: the ball goes to the other hand
//   'shoe:squeak'     {}
//   'rim:hit'         { position, strength }             strength 0..1
//   'backboard:hit'   { position, strength }
//   'ball:bounce'     { position, strength }             ball hit the floor (dribble or loose ball)
//   'net:swish'       { position }
//   'dunk'            { position, landing, characterId, yours, power, shatter }   landing: where the feet come down,
//                     shatter: backboard broke (Shaq)
//   'fire:start'      { characterId, modeId }            3 makes in a row: "on fire"
//   'fire:end'        {}
//   'celebrate'       { characterId, celebration }
//   'game:countdown'  { value }                          3, 2, 1, then 0 = "GO"
//   'game:start'      { modeId, characterId }
//   'game:tick'       { secondsLeft }                    once per second in timed modes, and
//                                                        when your shot clock runs out
//   'game:buzzer'     {}
//   'game:over'       { modeId, score, best, newRecord } or against others { modeId, won }
//   'match:call'      { kind, title, sub }               big text in a game against others (match/)
//                     kind: 'steal' | 'block' | 'whistle' (a foul, out of bounds ...) | 'their-...': bad for you | 'clock' ...
//   'ui:hover'        {}
//   'ui:select'       {}
//   'ui:back'         {}
//   'crowd:hype'      { level }                          0..1, how loud the crowd should be

const listeners = new Map();

export const gameEvents = {
  on(type, handler) {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(handler);
    return () => listeners.get(type)?.delete(handler);
  },
  emit(type, payload = {}) {
    listeners.get(type)?.forEach((handler) => {
      try {
        handler(payload);
      } catch (error) {
        console.error(`[gameEvents] ${type} handler failed`, error);
      }
    });
  },
};
