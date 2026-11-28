import assert from "node:assert/strict";
import test from "node:test";
import { overAnalysisCsv, overAnalysisRows } from "../src/lib/over-analysis.ts";
import type { InsightBall } from "../src/lib/match-insights.ts";

const ball = (over: number, patch: Partial<InsightBall> = {}): InsightBall => ({
  over,
  legal: true,
  batterRuns: 0,
  wide: 0,
  noBall: 0,
  bye: 0,
  legBye: 0,
  strikerId: "a",
  bowlerId: "b",
  fieldZone: "Not recorded",
  dismissalType: null,
  ...patch,
});

test("over analysis includes extras, cumulative wickets and incomplete overs", () => {
  const rows = overAnalysisRows([
    ...Array.from({ length: 6 }, () => ball(0, { batterRuns: 1 })),
    ball(1, { legal: false, wide: 1 }),
    ball(1, { batterRuns: 4 }),
    ball(1, { dismissalType: "bowled" }),
  ]);
  assert.deepEqual(rows[0], {
    over: 1,
    legalInOver: 6,
    runs: 6,
    wickets: 0,
    totalRuns: 6,
    totalWickets: 0,
    oversBowled: "1.0",
    runRate: 6,
  });
  assert.deepEqual(rows[1], {
    over: 2,
    legalInOver: 2,
    runs: 5,
    wickets: 1,
    totalRuns: 11,
    totalWickets: 1,
    oversBowled: "1.2",
    runRate: 8.25,
  });
  assert.match(overAnalysisCsv(rows), /2,2,5,1,11,1,1\.2,8\.25/);
});

test("wide-only starts do not show an invented run rate", () => {
  const rows = overAnalysisRows([ball(0, { legal: false, wide: 2 })]);
  assert.equal(rows[0]?.runRate, null);
  assert.equal(rows[0]?.oversBowled, "0.0");
  assert.match(overAnalysisCsv(rows), /1,0,2,0,2,0,0\.0,$/);
});

test("custom balls per over and invalid rules are handled", () => {
  const balls = Array.from({ length: 5 }, () => ball(0, { batterRuns: 1 }));
  assert.equal(overAnalysisRows(balls, 5)[0]?.oversBowled, "1.0");
  assert.equal(overAnalysisRows(balls, 5)[0]?.runRate, 5);
  for (const invalid of [0, -1, NaN, 2.5]) {
    assert.deepEqual(overAnalysisRows(balls, invalid), []);
  }
});
