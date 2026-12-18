import { useState } from 'react';
import Markdown from '../../../components/Markdown.jsx';

// A textarea with a "Preview" tab that shows exactly how the text will look on the site.
export default function MarkdownEditor({ id, value, onChange, onBlur, rows = 10, className = '', describedBy }) {
  const [preview, setPreview] = useState(false);
  const tabClass = (active) =>
    `rounded-lg px-3 py-1.5 text-xs font-medium transition ${active ? 'bg-accent/15 text-accent' : 'text-ink-300 hover:text-ink-100'}`;

  return (
    <div>
      <div className="mb-2 flex gap-1" role="tablist" aria-label="Editor mode">
        <button type="button" role="tab" aria-selected={!preview} className={tabClass(!preview)} onClick={() => setPreview(false)}>
          Write
        </button>
        <button type="button" role="tab" aria-selected={preview} className={tabClass(preview)} onClick={() => setPreview(true)}>
          Preview
        </button>
      </div>

      {preview ? (
        <div className="min-h-32 rounded-xl border border-white/10 bg-ink-850/60 p-4">
          {value?.trim() ? <Markdown>{value}</Markdown> : <p className="text-sm text-ink-500">Nothing to preview yet.</p>}
        </div>
      ) : (
        <textarea
          id={id}
          rows={rows}
          value={value ?? ''}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          aria-describedby={describedBy}
          className={`${className} font-mono text-[13px] leading-relaxed`}
        />
      )}
    </div>
  );
}
