// A tiny publish/subscribe "event bus". Game code announces what happened
// (gameEvents.emit('shot:result', {...})) and the sound, effects and HUD code
// listen (gameEvents.on('shot:result', handler)). Nobody needs to import anybody
// else, which keeps each part of the game independent.
//
// EVENT CATALOGUE (payload fields in braces; positions are plain {x, y, z} in metres)
//   'shot:charge'     { characterId }                    shot meter started
//   'shot:release'    { power, grade, position }         grade: 'perfect' | 'good' | 'early' | 'late'
//   'shot:result'     { made, points, swish, perfect, deep, zone, distance, streak, onFire, position, characterId }
//                     zone: 'paint' | 'mid' | 'three' | 'deep' | 'dunk'
//   'rim:hit'         { position, strength }             strength 0..1
//   'backboard:hit'   { position, strength }
//   'ball:bounce'     { position, strength }             ball hit the floor (dribble or loose ball)
//   'net:swish'       { position }
//   'dunk'            { position, characterId, power, shatter }   shatter: backboard broke (Shaq)
//   'fire:start'      { characterId }                    3 makes in a row: "on fire"
//   'fire:end'        {}
//   'celebrate'       { characterId, celebration }
//   'game:countdown'  { value }                          3, 2, 1, then 0 = "GO"
//   'game:start'      { modeId, characterId }
//   'game:tick'       { secondsLeft }                    once per second in timed modes
//   'game:buzzer'     {}
//   'game:over'       { modeId, score, best, newRecord }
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
