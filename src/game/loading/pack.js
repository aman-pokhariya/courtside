// Reads the .bin files that scripts/humans/pack.mjs writes:
// [u32 header length][JSON header][raw numbers]. No three.js in here, because
// a worker uses it too.
const VIEWS = { i16: Int16Array, u8: Uint8Array, u16: Uint16Array, u32: Uint32Array, f32: Float32Array };

export function parsePack(buffer) {
  const headerLength = new DataView(buffer).getUint32(0, true);
  const { arrays: listing, ...meta } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength)));
  const arrays = {};
  for (const [name, { type, length, offset }] of Object.entries(listing)) {
    arrays[name] = new VIEWS[type](buffer, 4 + headerLength + offset, length);
  }
  return { meta, arrays };
}

export async function fetchPack(url) {
  const response = await fetch(url);
  // A web server that answers "not found" with a page also says 200.
  if (!response.ok || (response.headers.get('content-type') ?? '').includes('text/html')) throw new Error(`${url} is missing`);
  return parsePack(await response.arrayBuffer());
}
