export interface GeometryPoint {
  x: number;
  y: number;
}

export function niceMax(values: readonly number[]): number {
  const largest = Math.max(0, ...values);
  if (largest === 0) return 1;
  const exponent = Math.floor(Math.log10(largest));
  const magnitude = Math.pow(10, exponent);
  const fraction = largest / magnitude;
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10];
  const niceFraction = steps.find((step) => fraction <= step) ?? 10;
  return niceFraction * magnitude;
}

export function yTicks(max: number, count = 4): number[] {
  if (count < 2) throw new Error("At least two ticks are required.");
  const step = max / (count - 1);
  return Array.from({ length: count }, (_, index) => Math.round(index * step));
}

export function lineGeometry(
  values: readonly number[],
  width: number,
  height: number,
  padding: number,
): GeometryPoint[] {
  if (values.length === 0) return [];
  if (width <= padding * 2 || height <= padding * 2) {
    throw new Error("Chart dimensions leave no drawing area.");
  }
  const max = niceMax(values);
  const innerWidth = width - padding * 2;
  const innerHeight = height - padding * 2;
  return values.map((value, index) => ({
    x:
      values.length === 1
        ? padding + innerWidth / 2
        : padding + (innerWidth * index) / (values.length - 1),
    y: height - padding - (Math.max(0, value) / max) * innerHeight,
  }));
}

export function pathFrom(points: readonly GeometryPoint[]): string {
  if (points.length === 0) return "";
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(2)},${point.y.toFixed(2)}`)
    .join(" ");
}

export function barFractions(values: readonly number[]): number[] {
  const largest = Math.max(0, ...values);
  if (largest === 0) return values.map(() => 0);
  return values.map((value) => Math.max(0, value) / largest);
}

export interface RetentionRow {
  cohort: string;
  month: string;
  retention_pct: number;
}

export interface RetentionMatrix {
  cohorts: string[];
  months: string[];
  cell: (cohort: string, month: string) => number | null;
}

export function retentionMatrix(rows: readonly RetentionRow[]): RetentionMatrix {
  const cohorts = Array.from(new Set(rows.map((row) => row.cohort))).sort();
  const months = Array.from(new Set(rows.map((row) => row.month))).sort();
  const values = new Map<string, number>();
  for (const row of rows) {
    values.set(`${row.cohort}|${row.month}`, row.retention_pct);
  }
  return {
    cohorts,
    months,
    cell: (cohort, month) => values.get(`${cohort}|${month}`) ?? null,
  };
}

export function heatAlpha(percent: number | null): number {
  if (percent === null || Number.isNaN(percent)) return 0;
  const clamped = Math.min(100, Math.max(0, percent));
  return 0.08 + (clamped / 100) * 0.68;
}
