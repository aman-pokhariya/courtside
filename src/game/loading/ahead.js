// Downloads what the next screens need while you're still looking at a menu.
// If a download fails here nothing happens: the screen that really needs the
// file asks again.
const quietly = (promise) => promise.catch(() => {});

export const loadStage = () => import('../GameStage.jsx');
export const loadPreview = () => import('../characters/CharacterPreview.jsx');

export const engineAhead = () => quietly(Promise.all([loadPreview(), loadStage()]));
export const legendAhead = (id) => quietly(import('../court/HumanPlayer.jsx').then((module) => module.preloadLegend(id)));
export const venueAhead = (id) => quietly(import('../venues/VenueScene.jsx').then((module) => module.preloadVenue(id)));
