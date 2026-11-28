import assert from "node:assert/strict";
import test from "node:test";
import type { InsightBall } from "../src/lib/match-insights.ts";
import { battingComparison, bowlingComparison } from "../src/lib/player-comparison.ts";

const ball = (patch: Partial<InsightBall> = {}): InsightBall => ({
  over: 0,
  legal: true,
  batterRuns: 0,
  wide: 0,
  noBall: 0,
  bye: 0,
  legBye: 0,
  strikerId: "a",
  bowlerId: "x",
  fieldZone: "Not recorded",
  dismissalType: null,
  ...patch,
});

test("batting comparison uses balls faced and preserves a zero-denominator unknown", () => {
  const rows = battingComparison([
    ball({ batterRuns: 4 }),
    ball({ legal: false, noBall: 1, batterRuns: 2 }),
    ball({ legal: false, wide: 1, strikerId: "b" }),
  ]);
  assert.equal(rows.find((row) => row.playerId === "a")?.strikeRate, 300);
  assert.equal(rows.find((row) => row.playerId === "b")?.strikeRate, null);
});

test("bowling comparison charges wides and no-balls but excludes byes and penalties", () => {
  const rows = bowlingComparison(
    [
      ball({ batterRuns: 2 }),
      ball({ bye: 4, penalty: 5 }),
      ball({ legal: false, wide: 1 }),
      ball({ legal: false, noBall: 1, bowlerId: "y" }),
    ],
    6,
  );
  assert.equal(rows.find((row) => row.playerId === "x")?.economy, 9);
  assert.equal(rows.find((row) => row.playerId === "y")?.economy, null);
  assert.deepEqual(bowlingComparison([ball()], 0), []);
  assert.equal(bowlingComparison([ball({ batterRuns: 2 })], 5)[0]?.economy, 10);
});
