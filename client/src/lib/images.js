// Cloudinary can resize and compress an image on the fly if you add
// instructions to its URL. "f_auto,q_auto" picks the best format and quality
// for each browser, which makes pages load much faster.

export function cloudinaryImage(url, transform) {
  if (!url || !url.includes('res.cloudinary.com') || !url.includes('/upload/')) return url;
  return url.replace('/upload/', `/upload/${transform}/`);
}

export const coverImage = (url) => cloudinaryImage(url, 'c_fill,w_960,h_540,f_auto,q_auto');

export const avatarImage = (url) => cloudinaryImage(url, 'c_fill,w_640,h_640,g_face,f_auto,q_auto');

export const thumbnailImage = (url) => cloudinaryImage(url, 'c_fill,w_720,h_450,f_auto,q_auto');

export const tinyImage = (url) => cloudinaryImage(url, 'c_fill,w_160,h_100,f_auto,q_auto');
