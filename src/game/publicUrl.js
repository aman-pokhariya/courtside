// The address of a file in public/, for example publicUrl('models/player.glb').
// Online the game lives in a folder (…github.io/courtside/). An address that
// starts with "/" would skip that folder, so never write one yourself.
// Vite fills in BASE_URL. The unit tests run in Node, which doesn't have it.
const BASE = import.meta.env?.BASE_URL ?? '/';

export const publicUrl = (path) => BASE + path;
