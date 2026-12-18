// Cloudinary stores images and the resume PDF, so our own server never keeps files.
import { v2 as cloudinary } from 'cloudinary';
import { config } from './env.js';

if (config.cloudinaryEnabled) {
  cloudinary.config({
    cloud_name: config.CLOUDINARY_CLOUD_NAME,
    api_key: config.CLOUDINARY_API_KEY,
    api_secret: config.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

// Uploads a file that Multer kept in memory and resolves with Cloudinary's answer.
export function uploadBuffer(buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      // The "image" type also accepts PDFs, and Cloudinary rejects anything that isn't a real image or PDF.
      { folder: 'portfolio', resource_type: 'image' },
      (error, result) => (error ? reject(error) : resolve(result)),
    );
    stream.end(buffer);
  });
}

// Deletes a file. It never throws, because a leftover image must not break a save.
export async function deleteFile(publicId) {
  if (!config.cloudinaryEnabled || !publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image', invalidate: true });
  } catch (error) {
    console.warn(`[cloudinary] Could not delete ${publicId}: ${error.message}`);
  }
}
