// Which pictures each venue uses, so the menus can start downloading them
// before the game needs them. Names are files in public/venues without their
// ending; scripts/pictures makes them. tests/pictures.test.js compares this
// list with the folder.
const set = (name, ...kinds) => (kinds.length ? kinds : ['diff', 'nor', 'rough']).map((kind) => `${name}_${kind}`);

export const BALL_PICTURES = set('shared/ball');

// These have people in the stands (see crowd/).
export const CROWDED = ['arena', 'gym'];

export const VENUE_PICTURES = {
  arena: set('arena/wood'),
  beach: ['beach/sky', ...set('beach/sand'), ...set('beach/planks'), ...set('shared/court')],
  gully: ['gully/sky', ...set('gully/plaster'), ...set('gully/concrete'), ...set('gully/shutter', 'diff', 'nor')],
  rooftop: ['rooftop/sky', 'rooftop/skyline', ...set('rooftop/tiles', 'nor', 'rough'), ...set('rooftop/concrete')],
  park: ['park/sky', ...set('park/grass', 'diff'), ...set('park/leaves', 'diff', 'alpha'), ...set('shared/asphalt'), ...set('shared/bark', 'diff')],
  gym: ['gym/sky', ...set('gym/block'), ...set('gym/wood')],
  bridge: ['bridge/sky', ...set('shared/asphalt'), ...set('bridge/concrete')],
  neon: ['neon/sky', ...set('shared/asphalt', 'diff', 'nor'), ...set('neon/brick'), ...set('neon/shutter', 'diff', 'nor')],
  canyon: ['canyon/sky', ...set('canyon/ground'), ...set('canyon/rock', 'diff', 'nor'), ...set('shared/court')],
  snow: ['snow/sky', ...set('snow/snow'), ...set('snow/planks', 'diff', 'nor'), ...set('snow/twigs', 'diff', 'alpha'), ...set('shared/asphalt', 'nor'), ...set('shared/bark', 'diff')],
};
