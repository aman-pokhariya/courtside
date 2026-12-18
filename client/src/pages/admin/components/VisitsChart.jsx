// Visits per day for the last 30 days, as columns (Part 12). One series, one
// colour. Hover or focus a day for its number, or switch to the table.
import { useState } from 'react';
import { ChartTooltip, DataTable, TableToggle } from '../../../components/charts/ChartParts.jsx';

const PLOT_HEIGHT = 160;

// Rounds the top of the scale up to a tidy number: 52 becomes 60, 130 becomes 150.
function niceMax(value) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((multiple) => multiple * power >= value);
  return step * power;
}

const shortDay = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const longDay = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export default function VisitsChart({ days }) {
  const [tip, setTip] = useState(null);
  const [showTable, setShowTable] = useState(false);
  const top = niceMax(Math.max(...days.map((day) => day.visits)));
  const peak = days.reduce((best, day) => (day.visits > best.visits ? day : best), days[0]);
  const ticks = [top, top / 2, 0];

  const show = (event, day) => {
    const plot = event.currentTarget.parentElement.getBoundingClientRect();
    const slot = event.currentTarget.getBoundingClientRect();
    setTip({
      x: slot.left - plot.left + slot.width / 2,
      y: PLOT_HEIGHT - (day.visits / top) * PLOT_HEIGHT,
      value: day.visits === 1 ? '1 visit' : `${day.visits} visits`,
      label: longDay(day.day),
    });
  };

  return (
    <figure>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <figcaption className="font-display font-semibold text-ink-100">Visits per day, last 30 days</figcaption>
        <TableToggle showTable={showTable} onChange={setShowTable} />
      </div>

      {showTable ? (
        <div className="max-h-72 overflow-y-auto">
          <DataTable caption="Visits per day" columns={['Day', 'Visits']} rows={[...days].reverse().map((day) => [longDay(day.day), day.visits])} />
        </div>
      ) : (
        <div className="flex gap-3">
          {/* The y-axis numbers */}
          <div className="relative w-8 shrink-0 text-right text-[11px] text-ink-400 tabular-nums" style={{ height: PLOT_HEIGHT }}>
            {ticks.map((tick) => (
              <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ top: PLOT_HEIGHT - (tick / top) * PLOT_HEIGHT }}>
                {tick}
              </span>
            ))}
          </div>

          <div className="min-w-0 flex-1">
            <div className="relative" style={{ height: PLOT_HEIGHT }} onPointerLeave={() => setTip(null)}>
              {/* Gridlines: thin, solid and quiet. The bottom one is the baseline. */}
              {ticks.map((tick) => (
                <div
                  key={tick}
                  aria-hidden="true"
                  className="absolute inset-x-0 h-px"
                  style={{ top: PLOT_HEIGHT - (tick / top) * PLOT_HEIGHT, background: tick === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)' }}
                />
              ))}
              <div className="absolute inset-0 flex">
                {days.map((day) => {
                  const height = (day.visits / top) * PLOT_HEIGHT;
                  return (
                    // The whole column is the hover target, much bigger than a thin bar.
                    <button
                      key={day.day}
                      type="button"
                      aria-label={`${longDay(day.day)}: ${day.visits} visits`}
                      onPointerEnter={(event) => show(event, day)}
                      onFocus={(event) => show(event, day)}
                      onBlur={() => setTip(null)}
                      className="group relative flex h-full flex-1 items-end justify-center focus-visible:outline-offset-0"
                    >
                      {day.visits > 0 && (
                        <span className="w-3/5 max-w-6 rounded-t-[4px] transition group-hover:brightness-125" style={{ height, background: 'var(--viz-1)' }} />
                      )}
                      {/* Only the busiest day gets a number on top, to keep the chart calm. */}
                      {day === peak && day.visits > 0 && (
                        <span className="absolute text-[11px] font-semibold text-ink-100" style={{ bottom: height + 4 }}>
                          {day.visits}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <ChartTooltip tip={tip} />
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-ink-400">
              <span>{shortDay(days[0].day)}</span>
              <span>{shortDay(days[Math.floor(days.length / 2)].day)}</span>
              <span>Today</span>
            </div>
          </div>
        </div>
      )}
    </figure>
  );
}
