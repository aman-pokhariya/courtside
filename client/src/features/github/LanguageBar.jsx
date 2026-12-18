// Your languages as one bar split into parts (Part 15): a "part-to-whole" chart.
// Each language keeps the colour of its position, and a 2px gap separates
// neighbours, so they stay distinct even for colour-blind visitors.
import { useState } from 'react';
import { ChartTooltip, DataTable, TableToggle } from '../../components/charts/ChartParts.jsx';

// The colour for the language in position `index` (0 = most used). "Other" is always grey.
export function languageColor(languages, name) {
  if (name === 'Other') return 'var(--viz-other)';
  const index = languages.findIndex((language) => language.name === name);
  return index === -1 ? 'var(--viz-other)' : `var(--viz-${index + 1})`;
}

export default function LanguageBar({ languages, measuredBy }) {
  const [tip, setTip] = useState(null);
  const [showTable, setShowTable] = useState(false);

  const showTip = (event, language) => {
    const box = event.currentTarget.parentElement.getBoundingClientRect();
    const segment = event.currentTarget.getBoundingClientRect();
    setTip({ x: segment.left - box.left + segment.width / 2, y: 0, value: `${language.percent}%`, label: language.name });
  };

  return (
    <figure>
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <figcaption className="font-display font-semibold text-ink-100">Languages</figcaption>
        <TableToggle showTable={showTable} onChange={setShowTable} />
      </div>

      {showTable ? (
        <DataTable caption="Share of each language" columns={['Language', 'Share']} rows={languages.map((language) => [language.name, `${language.percent}%`])} />
      ) : (
        <>
          <div className="relative flex h-3.5 gap-[2px]" onPointerLeave={() => setTip(null)}>
            {languages.map((language, index) => (
              <span
                key={language.name}
                tabIndex={0}
                aria-label={`${language.name}: ${language.percent}%`}
                onPointerEnter={(event) => showTip(event, language)}
                onFocus={(event) => showTip(event, language)}
                onBlur={() => setTip(null)}
                className={`h-full transition hover:brightness-125 focus-visible:brightness-125 ${index === 0 ? 'rounded-l-[4px]' : ''} ${index === languages.length - 1 ? 'rounded-r-[4px]' : ''}`}
                style={{ width: `${language.percent}%`, minWidth: 3, background: languageColor(languages, language.name) }}
              />
            ))}
            <ChartTooltip tip={tip} />
          </div>

          {/* The legend: a colour square, the name, then the share. Text stays in text colours. */}
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {languages.map((language) => (
              <li key={language.name} className="inline-flex items-center gap-2">
                <span className="size-2.5 rounded-[3px]" style={{ background: languageColor(languages, language.name) }} aria-hidden="true" />
                <span className="text-ink-300">{language.name}</span>
                <span className="font-semibold text-ink-100">{language.percent}%</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="mt-3 text-xs text-ink-400">
        {measuredBy === 'bytes' ? 'By amount of code in my most recently updated repositories.' : 'By the main language of each repository.'}
      </p>
    </figure>
  );
}
