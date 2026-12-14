import {
  barFractions,
  heatAlpha,
  lineGeometry,
  niceMax,
  pathFrom,
  retentionMatrix,
  yTicks,
} from "../charts";
import {
  formatCompactCurrency,
  formatCount,
  formatCurrency,
  formatMonth,
  formatPercent,
  formatShortMonth,
} from "../format";
import { strings, type Lang } from "../i18n";

interface TrendDatum {
  month: string;
  mrr: number;
}

export function MrrTrend({ data, lang }: { data: TrendDatum[]; lang: Lang }) {
  if (data.length === 0) return <p className="empty-note">—</p>;
  const width = 640;
  const height = 260;
  const padding = 46;
  const values = data.map((point) => point.mrr);
  const points = lineGeometry(values, width, height, padding);
  const ticks = yTicks(niceMax(values), 4);
  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="MRR by month">
        <title>MRR by month</title>
        {ticks.map((tick) => {
          const y = height - padding - (tick / niceMax(values)) * (height - padding * 2);
          return (
            <g key={tick}>
              <line x1={padding} x2={width - padding} y1={y} y2={y} className="grid-line" />
              <text x={padding - 8} y={y + 4} className="axis-label axis-label-y">
                {formatCompactCurrency(tick, lang)}
              </text>
            </g>
          );
        })}
        <path d={pathFrom(points)} className="trend-line" />
        {points.map((point, index) => (
          <circle key={data[index]!.month} cx={point.x} cy={point.y} r={3.4} className="trend-dot">
            <title>
              {formatMonth(data[index]!.month, lang)}: {formatCurrency(data[index]!.mrr, lang)}
            </title>
          </circle>
        ))}
        {data.map((point, index) => {
          const show = index % 2 === 0 || index === data.length - 1;
          return show ? (
            <text
              key={point.month}
              x={points[index]!.x}
              y={height - padding + 20}
              className="axis-label"
              textAnchor="middle"
            >
              {formatShortMonth(point.month, lang)}
            </text>
          ) : null;
        })}
      </svg>
      <table className="visually-hidden">
        <caption>MRR by month</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">MRR</th>
          </tr>
        </thead>
        <tbody>
          {data.map((point) => (
            <tr key={point.month}>
              <th scope="row">{formatMonth(point.month, lang)}</th>
              <td>{formatCurrency(point.mrr, lang)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface PlanDatum {
  plan: string;
  mrr: number;
  accounts: number;
}

export function PlanMix({ data, lang }: { data: PlanDatum[]; lang: Lang }) {
  if (data.length === 0) return <p className="empty-note">—</p>;
  const fractions = barFractions(data.map((row) => row.mrr));
  return (
    <ul className="bar-list">
      {data.map((row, index) => (
        <li key={row.plan}>
          <div className="bar-head">
            <span className="bar-name">{row.plan}</span>
            <span className="bar-value">{formatCurrency(row.mrr, lang)}</span>
          </div>
          <div className="bar-track" aria-hidden="true">
            <span className="bar-fill" style={{ width: `${Math.max(2, fractions[index]! * 100)}%` }} />
          </div>
          <span className="bar-sub">
            {formatCount(row.accounts, lang)} {strings[lang].accounts.toLowerCase()}
          </span>
        </li>
      ))}
    </ul>
  );
}

interface RetentionDatum {
  cohort: string;
  month: string;
  retention_pct: number;
}

export function CohortHeatmap({ data, lang }: { data: RetentionDatum[]; lang: Lang }) {
  const matrix = retentionMatrix(data);
  if (matrix.cohorts.length === 0) return <p className="empty-note">—</p>;
  return (
    <div className="heatmap-wrap">
      <table className="heatmap">
        <caption className="visually-hidden">Cohort retention percentages by month</caption>
        <thead>
          <tr>
            <th scope="col">{strings[lang].cohort}</th>
            {matrix.months.map((month) => (
              <th scope="col" key={month}>
                {formatShortMonth(month, lang)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.cohorts.map((cohort) => (
            <tr key={cohort}>
              <th scope="row">{formatMonth(cohort, lang)}</th>
              {matrix.months.map((month) => {
                const value = matrix.cell(cohort, month);
                return (
                  <td
                    key={month}
                    style={{ backgroundColor: `rgba(31, 122, 99, ${heatAlpha(value).toFixed(2)})` }}
                    title={value === null ? "—" : `${cohort} / ${month}: ${formatPercent(value, lang)}`}
                  >
                    {value === null ? "·" : formatPercent(value, lang)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
