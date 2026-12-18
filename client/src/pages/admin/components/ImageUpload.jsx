// Picks a file, uploads it to Cloudinary through our API, and gives the form
// back { url, publicId }. The file is only linked to your content after you click Save.
import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiFileText, FiImage, FiLoader, FiTrash2, FiUpload } from 'react-icons/fi';
import { adminApi } from '../../../api/admin.js';
import { getErrorMessage } from '../../../api/client.js';
import { MAX_UPLOAD_MB } from '../../../lib/constants.js';
import { tinyImage } from '../../../lib/images.js';

const ACCEPT = {
  image: 'image/png,image/jpeg,image/webp,image/gif,image/avif',
  file: 'application/pdf',
};

export default function ImageUpload({ id, kind = 'image', value, onChange }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const isPdf = kind === 'file';

  async function handleFileChosen(event) {
    const file = event.target.files?.[0];
    event.target.value = ''; // lets you pick the same file again later
    if (!file) return;
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      toast.error(`That file is bigger than ${MAX_UPLOAD_MB} MB. Please pick a smaller one.`);
      return;
    }

    setUploading(true);
    try {
      const uploaded = await adminApi.upload(file);
      onChange(uploaded);
      toast.success('Uploaded. Click Save to keep it.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="grid h-24 w-40 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-ink-850">
        {value?.url && !isPdf && <img src={tinyImage(value.url)} alt="Current upload" className="size-full object-cover" />}
        {value?.url && isPdf && (
          <a href={value.url} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-1 text-xs text-accent">
            <FiFileText className="size-7" /> View PDF
          </a>
        )}
        {!value?.url && (isPdf ? <FiFileText className="size-7 text-ink-500" /> : <FiImage className="size-7 text-ink-500" />)}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost btn-sm" disabled={uploading} onClick={() => inputRef.current?.click()}>
          {uploading ? <FiLoader className="animate-spin" /> : <FiUpload />}
          {uploading ? 'Uploading…' : value?.url ? 'Replace' : 'Upload'}
        </button>
        {value?.url && !uploading && (
          <button type="button" className="btn btn-danger btn-sm" onClick={() => onChange(null)}>
            <FiTrash2 /> Remove
          </button>
        )}
      </div>

      <input ref={inputRef} id={id} type="file" accept={ACCEPT[kind]} className="hidden" onChange={handleFileChosen} />
    </div>
  );
}
