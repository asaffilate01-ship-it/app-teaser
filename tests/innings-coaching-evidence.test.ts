import assert from "node:assert/strict";
import test from "node:test";
import { inningsCoachingEvidence } from "../src/lib/innings-coaching-evidence.ts";
import type { InsightBall } from "../src/lib/match-insights.ts";

const ball = (patch: Partial<InsightBall> = {}): InsightBall => ({
  over: 0,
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

test("coaching evidence distinguishes legal dot balls, extras and unmapped bat runs", () => {
  const evidence = inningsCoachingEvidence([
    ball(),
    ball({ batterRuns: 4, fieldZone: "Cover" }),
    ball({ batterRuns: 6 }),
    ball({ legal: false, wide: 2 }),
    ball({ legal: false, penalty: 5 }),
    ball({ bye: 3 }),
  ]);
  assert.equal(evidence.deliveries, 6);
  assert.equal(evidence.legalBalls, 4);
  assert.equal(evidence.dotBalls, 1);
  assert.equal(evidence.dotBallPercent, 25);
  assert.equal(evidence.extras, 10);
  assert.equal(evidence.wideNoBallRuns, 2);
  assert.equal(evidence.extraPercent, 50);
  assert.equal(evidence.fourSixRuns, 10);
  assert.equal(evidence.fourSixPercent, 50);
  assert.equal(evidence.placedRuns, 4);
  assert.equal(evidence.unplacedRuns, 6);
  assert.equal(evidence.placementPercent, 40);
});

test("empty or extras-only samples preserve unknown denominators", () => {
  const empty = inningsCoachingEvidence([]);
  assert.equal(empty.dotBallPercent, null);
  assert.equal(empty.extraPercent, null);
  assert.equal(empty.fourSixPercent, null);
  assert.equal(empty.placementPercent, null);
  const wide = inningsCoachingEvidence([ball({ legal: false, wide: 1 })]);
  assert.equal(wide.dotBallPercent, null);
  assert.equal(wide.extraPercent, 100);
  assert.equal(wide.placementPercent, null);
});
