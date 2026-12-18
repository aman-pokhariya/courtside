// POST /api/admin/upload: sends one image or PDF to Cloudinary and returns
// { url, publicId }. The form then saves those two values with the document.
import { uploadBuffer } from '../config/cloudinary.js';
import { HttpError } from '../utils/httpError.js';

export async function uploadFile(req, res) {
  if (!req.file) {
    throw new HttpError(400, 'Choose a file to upload (send it in a form field named "file")');
  }

  try {
    const result = await uploadBuffer(req.file.buffer);
    res.status(201).json({ url: result.secure_url, publicId: result.public_id });
  } catch (error) {
    const status = error?.http_code && error.http_code < 500 ? 400 : 502;
    throw new HttpError(status, `Cloudinary could not save the file: ${error?.message ?? 'unknown error'}`);
  }
}
