// Downloads and unpacks the crowd next to the page, so the page never waits.
import { fetchPack } from '../loading/pack.js';
import { bake } from './bake.js';

self.onmessage = async ({ data: url }) => {
  try {
    const { meta, arrays } = await fetchPack(url);
    const { texels, width, height } = bake({ meta, arrays });
    const { look, part, twist, index0, index1, index2 } = arrays;
    self.postMessage({ meta, arrays: { look, part, twist, index0, index1, index2 }, texels, width, height }, [texels.buffer]);
  } catch (error) {
    self.postMessage({ error: String(error?.message ?? error) });
  }
};
