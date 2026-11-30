import assert from "node:assert/strict";
import test from "node:test";
import { scoreChartRange } from "../src/lib/score-chart-range.ts";

test("signed chart ranges include zero, negative runs and positive totals", () => {
  const range = scoreChartRange([-11, -5, 4, 9]);
  assert.ok(range.lower <= -11);
  assert.ok(range.upper >= 9);
  assert.ok(range.ticks.includes(0));
  assert.ok(range.ticks.length <= 9);
});

test("chart domains cover extreme required rates without allocating thousands of ticks", () => {
  const range = scoreChartRange([0, 20, 1000000]);
  assert.ok(range.upper >= 1000000);
  assert.ok(range.ticks.length <= 9);
  assert.equal(scoreChartRange([]).lower, 0);
  assert.ok(scoreChartRange([]).upper > 0);
});
