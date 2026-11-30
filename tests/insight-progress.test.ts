import assert from "node:assert/strict";
import test from "node:test";
import { InsightProgressError, verifyInsightProgress } from "../src/lib/insight-progress.ts";
import type { InsightBall, InsightInningsData } from "../src/lib/match-insights.ts";

const ball: InsightBall = {
  over: 0,
  legal: true,
  batterRuns: 4,
  wide: 0,
  noBall: 0,
  bye: 0,
  legBye: 0,
  strikerId: "batter",
  bowlerId: "bowler",
  fieldZone: "Cover",
  dismissalType: null,
};
const innings = (balls: InsightBall[]): InsightInningsData[] => [
  { id: "innings", number: 1, battingTeamId: "home", bowlingTeamId: "away", target: null, balls },
];
const projection = (overs: [number, number][]) => [{ battingTeamId: "home", overs }];

test("consistent progress supports signed team totals and missing legacy projections", () => {
  const rows = innings([
    ball,
    { ...ball, batterRuns: 0, wicketPenalty: 5, dismissalType: "bowled" },
  ]);
  assert.equal(verifyInsightProgress(rows, projection([[-1, 1]])), "consistent");
  assert.equal(verifyInsightProgress(rows, null), "unavailable");
  assert.equal(verifyInsightProgress(innings([]), projection([])), "consistent");
});

test("missing deductions, retirements and mismatched overs cannot be silently published", () => {
  const rows = innings([ball, { ...ball, batterRuns: 0, dismissalType: "bowled" }]);
  for (const progress of [
    projection([[-1, 1]]),
    projection([[4, 2]]),
    projection([]),
    projection([
      [0, 0],
      [4, 1],
    ]),
    [{ battingTeamId: "away", overs: [[4, 1]] }],
    projection([[4, -1]]),
    {},
    [],
  ]) {
    assert.throws(() => verifyInsightProgress(rows, progress), InsightProgressError);
  }
});

test("progress comparison checks every over rather than just the final total", () => {
  const rows = innings([ball, { ...ball, over: 1, batterRuns: 2 }]);
  assert.equal(
    verifyInsightProgress(
      rows,
      projection([
        [4, 0],
        [2, 0],
      ]),
    ),
    "consistent",
  );
  assert.throws(() =>
    verifyInsightProgress(
      rows,
      projection([
        [3, 0],
        [3, 0],
      ]),
    ),
  );
});
