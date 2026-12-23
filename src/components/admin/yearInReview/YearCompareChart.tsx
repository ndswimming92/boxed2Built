import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MonthTotal, YearTotals } from '../../../utils/yearInReview';

interface YearCompareChartProps {
  title: string;
  dataKey: 'revenue' | 'jobs';
  current: YearTotals;
  previous: YearTotals | null;
  formatValue: (value: number) => string;
  /** Privacy mode: keep the shape, drop the figures on the axis. */
  hideAxisValues?: boolean;
}

// Brand navy and gold, checked for color-blind separation. Gold is faint on
// white, so the figures are also given as a table under the charts.
const CURRENT_COLOR = '#2a4da5';
const PREVIOUS_COLOR = '#d9a441';
const AXIS_TEXT = '#64748b';
const GRID = '#e2e8f0';

/** One measure, month by month, with the two years side by side. */
export default function YearCompareChart({ title, dataKey, current, previous, formatValue, hideAxisValues }: YearCompareChartProps) {
  const data = current.months.map((month, i) => ({
    label: month.label,
    fullLabel: month.fullLabel,
    current: month[dataKey],
    previous: previous?.months[i][dataKey] ?? 0,
  }));
  const series = [
    ...(previous ? [{ key: 'previous', year: previous.year, color: PREVIOUS_COLOR }] : []),
    { key: 'current', year: current.year, color: CURRENT_COLOR },
  ];

  return (
    <figure className="min-w-0">
      <figcaption className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-slate-900">{title}</span>
        {previous && (
          <span className="flex gap-4 text-sm text-slate-700">
            {series.map(s => (
              <span key={s.key} className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
                {s.year}
              </span>
            ))}
          </span>
        )}
      </figcaption>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap="22%" barGap={2}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: GRID }} tick={{ fill: AXIS_TEXT, fontSize: 11 }} interval="preserveStartEnd" minTickGap={4} />
            <YAxis
              width={hideAxisValues ? 8 : 48}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              tick={hideAxisValues ? false : { fill: AXIS_TEXT, fontSize: 11 }}
              tickFormatter={formatValue}
            />
            <Tooltip
              cursor={{ fill: '#f1f5f9' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const point = payload[0].payload as (typeof data)[number];
                return (
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                    <p className="font-medium text-slate-600">{point.fullLabel}</p>
                    {series.map(s => (
                      <p key={s.key} className="mt-1 flex items-center gap-1.5 text-sm text-slate-900 tabular-nums">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
                        {s.year}: <strong>{formatValue(point[s.key as 'current' | 'previous'])}</strong>
                      </p>
                    ))}
                  </div>
                );
              }}
            />
            {series.map(s => (
              <Bar key={s.key} dataKey={s.key} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

/** The same numbers as text, for anyone who would rather read than compare bars. */
export function MonthTable({ current, previous, formatMoney }: { current: YearTotals; previous: YearTotals | null; formatMoney: (value: number) => string }) {
  const years = previous ? [previous, current] : [current];
  const cell = (month: MonthTotal) => `${formatMoney(month.revenue)} (${month.jobs})`;
  return (
    <details className="mt-4">
      <summary className="cursor-pointer text-sm font-medium text-brand-navy">Show every month as a table</summary>
      <table className="mt-3 w-full text-left text-sm tabular-nums">
        <caption className="sr-only">Money earned each month, with the number of jobs in brackets</caption>
        <thead>
          <tr className="border-b border-slate-200 text-slate-600">
            <th scope="col" className="py-2 font-medium">Month</th>
            {years.map(year => <th key={year.year} scope="col" className="py-2 text-right font-medium">{year.year} (jobs)</th>)}
          </tr>
        </thead>
        <tbody>
          {current.months.map(month => (
            <tr key={month.month} className="border-b border-slate-100 text-slate-800">
              <th scope="row" className="py-1.5 font-normal">{month.fullLabel}</th>
              {years.map(year => <td key={year.year} className="py-1.5 text-right">{cell(year.months[month.month])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
