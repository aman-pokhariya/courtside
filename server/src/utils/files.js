// Keeps Cloudinary tidy: when an image is replaced or its document is
// deleted, the old file is deleted too.
import { deleteFile } from '../config/cloudinary.js';

// Notes which Cloudinary files a document uses right now, before we change it.
export function fileIds(doc, fields) {
  return Object.fromEntries(fields.map((field) => [field, doc?.[field]?.publicId ?? null]));
}

// After a save, deletes every file that was replaced or removed.
export async function deleteReplacedFiles(before, doc, fields) {
  await Promise.all(
    fields.map((field) => {
      const oldId = before[field];
      const newId = doc?.[field]?.publicId ?? null;
      return oldId && oldId !== newId ? deleteFile(oldId) : null;
    }),
  );
}

// After a delete, removes all of the document's files.
export async function deleteAllFiles(doc, fields) {
  await Promise.all(fields.map((field) => deleteFile(doc?.[field]?.publicId)));
}
