// The year of GitHub activity as a grid of squares (Part 15): a heatmap.
// One column per week, one row per weekday. Darker or brighter means more
// contributions that day, always in one colour, so "more" is easy to read.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChartTooltip, DataTable, TableToggle } from '../../components/charts/ChartParts.jsx';
import { compactNumber } from '../../lib/format.js';

const CELL = 11;
const GAP = 3;
const STEP = CELL + GAP;
const TOP = 18; // room for month names
const LEFT = 30; // room for weekday names
const DAY_MS = 24 * 3600 * 1000;

const dayLabel = (date) => date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const monthName = (date) => date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });

export default function ContributionGraph({ contributions }) {
  const [tip, setTip] = useState(null);
  const [showTable, setShowTable] = useState(false);
  const scroller = useRef(null);

  // Work out where each day goes: its week (column) and weekday (row).
  const { cells, weeks, months, monthTotals } = useMemo(() => {
    const start = new Date(`${contributions.start}T00:00:00Z`);
    const firstWeekday = start.getUTCDay(); // 0 = Sunday, GitHub's first row
    const list = contributions.days.map(([count, level], index) => {
      const slot = firstWeekday + index;
      return { date: new Date(start.getTime() + index * DAY_MS), count, level, column: Math.floor(slot / 7), row: slot % 7 };
    });

    // A month label sits above the first column where that month starts.
    const labels = [];
    const totals = new Map();
    for (const cell of list) {
      const key = cell.date.toISOString().slice(0, 7);
      totals.set(key, (totals.get(key) ?? 0) + cell.count);
      if (cell.date.getUTCDate() === 1 || (labels.length === 0 && cell.date.getUTCDate() < 8)) {
        if (!labels.some((label) => label.key === key)) labels.push({ key, column: cell.column, name: monthName(cell.date) });
      }
    }
    return { cells: list, weeks: (list.at(-1)?.column ?? 0) + 1, months: labels, monthTotals: totals };
  }, [contributions]);

  // Start scrolled to the newest weeks on small screens.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [showTable]);

  const width = LEFT + weeks * STEP;
  const height = TOP + 7 * STEP;

  return (
    <figure>
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <figcaption className="font-display font-semibold text-ink-100">
          {compactNumber(contributions.total)} contributions in the last year
        </figcaption>
        <TableToggle showTable={showTable} onChange={setShowTable} />
      </div>

      {showTable ? (
        <DataTable
          caption="Contributions per month"
          columns={['Month', 'Contributions']}
          rows={[...monthTotals.entries()].map(([key, total]) => [new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }), total])}
        />
      ) : (
        <>
          {/* The tooltip sits in this outer box, which doesn't scroll, so it's never cut off. */}
          <div className="relative" onPointerLeave={() => setTip(null)}>
            <div ref={scroller} className="overflow-x-auto pb-1">
              <svg width={width} height={height} role="img" aria-label={`${contributions.total} contributions in the last year. Use "Show as table" for the monthly numbers.`}>
                {months.map((month) => (
                  <text key={month.key} x={LEFT + month.column * STEP} y={11} className="fill-ink-400 text-[10px]">
                    {month.name}
                  </text>
                ))}
                {[
                  ['Mon', 1],
                  ['Wed', 3],
                  ['Fri', 5],
                ].map(([name, row]) => (
                  <text key={name} x={0} y={TOP + row * STEP + CELL - 2} className="fill-ink-400 text-[10px]">
                    {name}
                  </text>
                ))}
                {cells.map((cell) => (
                  <rect
                    key={cell.date.getTime()}
                    x={LEFT + cell.column * STEP}
                    y={TOP + cell.row * STEP}
                    width={CELL}
                    height={CELL}
                    rx={2}
                    style={{ fill: `var(--viz-seq-${cell.level})` }}
                    className="transition hover:stroke-ink-100"
                    strokeWidth={1.5}
                    onPointerEnter={() =>
                      setTip({
                        x: LEFT + cell.column * STEP + CELL / 2 - (scroller.current?.scrollLeft ?? 0),
                        y: TOP + cell.row * STEP,
                        value: cell.count === 1 ? '1 contribution' : `${cell.count} contributions`,
                        label: dayLabel(cell.date),
                      })
                    }
                  />
                ))}
              </svg>
            </div>
            <ChartTooltip tip={tip} />
          </div>

          {/* The scale legend: what each shade means */}
          <div className="mt-2 flex items-center justify-end gap-1.5 text-xs text-ink-400" aria-hidden="true">
            Less
            {[0, 1, 2, 3, 4].map((level) => (
              <span key={level} className="size-[11px] rounded-[2px]" style={{ background: `var(--viz-seq-${level})` }} />
            ))}
            More
          </div>
        </>
      )}
    </figure>
  );
}
