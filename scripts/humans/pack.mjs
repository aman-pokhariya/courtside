// A tiny binary container: [u32 header length][JSON header][raw arrays].
// Read in the browser by src/game/characters/human/humanAssets.js.
import fs from 'node:fs';

const TYPES = { Int16Array: 'i16', Uint8Array: 'u8', Uint16Array: 'u16', Uint32Array: 'u32', Float32Array: 'f32' };

export function writePack(file, meta, arrays) {
  let offset = 0;
  const listing = {};
  const chunks = [];
  for (const [name, array] of Object.entries(arrays)) {
    listing[name] = { type: TYPES[array.constructor.name], length: array.length, offset };
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    const pad = (4 - (bytes.length % 4)) % 4;
    chunks.push(bytes, Buffer.alloc(pad));
    offset += bytes.length + pad;
  }
  let header = JSON.stringify({ ...meta, arrays: listing });
  header += ' '.repeat((4 - (Buffer.byteLength(header) % 4)) % 4);
  const head = Buffer.alloc(4);
  head.writeUInt32LE(Buffer.byteLength(header));
  fs.writeFileSync(file, Buffer.concat([head, Buffer.from(header), ...chunks]));
  return fs.statSync(file).size;
}
