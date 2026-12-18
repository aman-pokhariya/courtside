// The most viewed projects or posts, as short horizontal bars (Part 12).
// Every bar is the same colour, because they're one series: the length shows the number.
import { Link } from 'react-router';

export default function TopViewed({ title, items, linkPrefix, emptyText }) {
  const most = Math.max(1, ...items.map((item) => item.views));
  return (
    <section>
      <h3 className="mb-3 text-sm font-semibold text-ink-100">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-ink-400">{emptyText}</p>
      ) : (
        <ol className="space-y-3">
          {items.map((item) => (
            <li key={item.slug}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <Link to={`${linkPrefix}/${item.slug}`} target="_blank" className="truncate text-ink-200 hover:text-accent">
                  {item.title}
                </Link>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="h-2.5 rounded-r-[4px]" style={{ width: `${(item.views / most) * 85}%`, minWidth: 4, background: 'var(--viz-1)' }} aria-hidden="true" />
                <span className="text-xs font-semibold text-ink-100 tabular-nums">{item.views}</span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
