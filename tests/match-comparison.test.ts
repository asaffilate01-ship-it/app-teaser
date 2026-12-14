import assert from "node:assert/strict";
import test from "node:test";
import type { InsightBall } from "../src/lib/match-insights.ts";
import {
  comparableCompletedMatch,
  recordedPlayerMatchSample,
  requireComparisonRevision,
} from "../src/lib/match-comparison.ts";

const state = {
  winModelEligible: true,
  superOver: false,
  rain: null,
  settings: { inningsPerSide: 1, ballsPerOver: 6, oversPerInnings: 20 },
  progress: [{ superOver: false }, { superOver: false }],
};
const revision = {
  id: "match",
  updatedAt: "2026-12-14T08:00:00Z",
  status: "completed",
  home: "home",
  away: "away",
  state,
};
const scope = { organisationId: "club", sourceRevision: revision.updatedAt };
const ball = (patch: Partial<InsightBall> = {}): InsightBall => ({
  over: 0,
  legal: true,
  batterRuns: 0,
  wide: 0,
  noBall: 0,
  bye: 0,
  legBye: 0,
  strikerId: "player",
  bowlerId: "other",
  fieldZone: "Not recorded",
  dismissalType: null,
  ...patch,
});
const innings = [
  {
    id: "one",
    number: 1,
    battingTeamId: "home",
    bowlingTeamId: "away",
    target: null,
    progressVerification: "consistent" as const,
    balls: [
      ball({ batterRuns: 4 }),
      ball({ batterRuns: 2, legal: false, noBall: 1 }),
      ball({ wide: 1, legal: false }),
    ],
  },
  {
    id: "two",
    number: 2,
    battingTeamId: "away",
    bowlingTeamId: "home",
    target: 8,
    progressVerification: "consistent" as const,
    balls: [
      ball({ strikerId: "opponent", bowlerId: "player", bye: 4 }),
      ball({ strikerId: "opponent", bowlerId: "player", dismissalType: "run-out" }),
      ball({ strikerId: "opponent", bowlerId: "player", dismissalType: "bowled" }),
      ball({ strikerId: "opponent", bowlerId: "player", wide: 1, legal: false }),
    ],
  },
];

test("comparison eligibility excludes incomplete, legacy and nonconventional match evidence", () => {
  assert.equal(comparableCompletedMatch("completed", state), true);
  assert.equal(comparableCompletedMatch("live", state), false);
  for (const patch of [
    { winModelEligible: false },
    { winModelEligible: undefined },
    { rain: {} },
    { settings: { ...state.settings, ballsPerOver: 5 } },
    { settings: { ...state.settings, inningsPerSide: 2 } },
    { progress: [] },
    { progress: [{ superOver: false }, { superOver: true }] },
  ])
    assert.equal(comparableCompletedMatch("completed", { ...state, ...patch }), false);
});

test("comparison reads require the selected club and unchanged source revision", () => {
  assert.doesNotThrow(() => requireComparisonRevision(revision, "club", scope));
  assert.throws(() => requireComparisonRevision(revision, "other-club", scope));
  assert.throws(() =>
    requireComparisonRevision({ ...revision, updatedAt: "2026-12-14T08:01:00Z" }, "club", scope),
  );
  assert.throws(() => requireComparisonRevision({ ...revision, status: "live" }, "club", scope));
});

test("recorded player comparison separates batting, bowling and denominators", () => {
  const sample = recordedPlayerMatchSample(innings, "player");
  assert.equal(sample.batting?.runs, 6);
  assert.equal(sample.batting?.balls, 2);
  assert.equal(sample.batting?.strikeRate, 300);
  assert.equal(sample.batting?.fours, 1);
  assert.equal(sample.bowling?.wickets, 1);
  assert.equal(sample.bowling?.runs, 1);
  assert.equal(sample.bowling?.legalBalls, 3);
  assert.equal(sample.bowling?.economy, 2);
  assert.deepEqual(recordedPlayerMatchSample(innings, "not-recorded"), {
    batting: null,
    bowling: null,
  });
});

test("a partial, duplicate or inconsistent innings never passes as a comparison", () => {
  assert.throws(() => recordedPlayerMatchSample(innings.slice(0, 1), "player"));
  assert.throws(() => recordedPlayerMatchSample([innings[0]!, innings[0]!], "player"));
  assert.throws(() =>
    recordedPlayerMatchSample(
      [{ ...innings[0]!, progressVerification: "unavailable" }, innings[1]!],
      "player",
    ),
  );
  assert.throws(() =>
    recordedPlayerMatchSample(
      [{ ...innings[0]!, balls: [ball({ wicketPenalty: 5 })] }, innings[1]!],
      "player",
    ),
  );
});
