// Shows Markdown text (your bio and project write-ups) as formatted HTML.
// react-markdown never runs raw HTML from the text and cleans dangerous links,
// so content from the database can't inject scripts into the page.
import ReactMarkdown from 'react-markdown';
import { Link } from 'react-router';
import remarkGfm from 'remark-gfm';
import { isExternalLink } from '../lib/format.js';

// A page of this app, like /projects/moon-animation, as opposed to a file like
// /demos/moon.html. App pages open with React Router, without reloading the site.
const isAppPage = (href = '') => href.startsWith('/') && !href.startsWith('//') && !/\.[a-z0-9]+($|[?#])/i.test(href);

function MarkdownLink({ href, children }) {
  if (isAppPage(href)) return <Link to={href}>{children}</Link>;
  const external = isExternalLink(href);
  return (
    <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {children}
    </a>
  );
}

const components = { a: MarkdownLink };

export default function Markdown({ children, className = '' }) {
  return (
    <div className={`prose-custom ${className}`}>
      {/* remark-gfm adds GitHub extras: tables, task lists and auto-linked URLs */}
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
