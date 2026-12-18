import { lazy, Suspense } from 'react';

// The Markdown renderer is fairly big, and nothing above the fold needs it.
// lazy() moves it into its own file that downloads in the background, so the
// hero appears sooner. Until it arrives, the text shows as plain paragraphs.
const Markdown = lazy(() => import('./Markdown.jsx'));

function PlainText({ text, className }) {
  const paragraphs = String(text ?? '')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/[*_`#>]/g, '').trim())
    .filter(Boolean);
  return (
    <div className={`prose-custom ${className}`}>
      {paragraphs.map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </div>
  );
}

export default function LazyMarkdown({ children, className = '' }) {
  return (
    <Suspense fallback={<PlainText text={children} className={className} />}>
      <Markdown className={className}>{children}</Markdown>
    </Suspense>
  );
}
