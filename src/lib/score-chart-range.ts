/** Shared signed chart domain: always include zero and bound the tick count. */
export function scoreChartRange(values: readonly number[], minimumTop = 6) {
  let min = 0;
  let max = minimumTop;
  for (const value of values) {
    if (!Number.isFinite(value)) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  const ideal = Math.max(1, (max - min) / 6);
  const magnitude = 10 ** Math.floor(Math.log10(ideal));
  const step = [1, 2, 5, 10].map((factor) => factor * magnitude).find((n) => n >= ideal)!;
  const lower = Math.floor(min / step) * step;
  const upper = Math.ceil(max / step) * step;
  const ticks = Array.from(
    { length: Math.round((upper - lower) / step) + 1 },
    (_, index) => lower + index * step,
  );
  return { lower, upper, ticks };
}
