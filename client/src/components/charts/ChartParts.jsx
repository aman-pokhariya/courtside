// Small pieces every chart on the site shares (Parts 12 and 15).

// The hover label. The number comes first and stands out; the name follows.
// x and y are pixels inside the chart's box, which must be position: relative.
export function ChartTooltip({ tip }) {
  if (!tip) return null;
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-white/10 bg-ink-800 px-2.5 py-1.5 text-xs whitespace-nowrap shadow-lg"
      style={{ left: tip.x, top: tip.y - 8 }}
    >
      <span className="font-semibold text-ink-100">{tip.value}</span>
      {tip.label && <span className="ml-1.5 text-ink-300">{tip.label}</span>}
    </div>
  );
}

// Every chart can also be read as a plain table, which works with screen
// readers and for anyone who finds colours hard to tell apart.
export function TableToggle({ showTable, onChange }) {
  return (
    <button type="button" onClick={() => onChange(!showTable)} className="text-xs font-medium text-ink-400 underline-offset-4 hover:text-accent hover:underline" aria-pressed={showTable}>
      {showTable ? 'Show as chart' : 'Show as table'}
    </button>
  );
}

export function DataTable({ caption, columns, rows }) {
  return (
    <table className="w-full text-left text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="border-b border-white/10 text-xs text-ink-400">
          {columns.map((column, index) => (
            <th key={column} scope="col" className={`py-2 font-medium ${index > 0 ? 'text-right' : ''}`}>
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {rows.map((row) => (
          <tr key={row[0]} className="border-b border-white/5 text-ink-200">
            {row.map((cell, index) => (
              <td key={index} className={`py-1.5 ${index > 0 ? 'text-right' : ''}`}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
