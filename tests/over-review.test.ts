import assert from "node:assert/strict";
import test from "node:test";
import {
  createMatch,
  currentInnings,
  correctDelivery,
  recordDelivery,
  undoLastDelivery,
  type CricketMatch,
  type RecordDeliveryInput,
} from "../src/lib/cricket.ts";
import { compareOverTally, latestCompletedOverReview } from "../src/lib/over-review.ts";

function fixture(ballsPerOver = 6) {
  return createMatch({
    homeTeamName: "Practice North",
    awayTeamName: "Practice South",
    homePlayers: ["One", "Two", "Three", "Four"],
    awayPlayers: ["Five", "Six", "Seven", "Eight"],
    battingFirst: "home",
    settings: {
      format: "Custom",
      oversPerInnings: 10,
      inningsPerSide: 1,
      ballsPerOver,
      ground: "Practice",
      weather: "Clear",
      startTime: "2026-12-14T10:00:00Z",
    },
  });
}

function ball(match: CricketMatch, patch: Partial<RecordDeliveryInput> = {}) {
  const innings = currentInnings(match);
  return recordDelivery(match, {
    strikerId: innings.strikerId,
    nonStrikerId: innings.nonStrikerId,
    bowlerId: innings.bowlerId,
    end: innings.end,
    deliveryStyle: "Medium",
    outcome: "hit",
    batterRuns: 0,
    ...patch,
  });
}

test("only completed overs count; extras do not advance legal ball count", () => {
  let match = fixture();
  match = ball(match, { extras: { wide: 1 } });
  match = ball(match, { extras: { noBall: 1 }, batterRuns: 4 });
  for (let i = 0; i < 5; i++) match = ball(match);
  assert.equal(latestCompletedOverReview(match), null);
  match = ball(match, { batterRuns: 2 });
  const review = latestCompletedOverReview(match)!;
  assert.equal(review.over, 1);
  assert.equal(review.deliveryCount, 8);
  assert.equal(review.legalBalls, 6);
  assert.equal(review.netRuns, 8);
  assert.equal(review.extras, 2);
  assert.deepEqual(review.boundaryScore, { runs: 8, wickets: 0, overs: "1.0" });
  assert.equal(review.atBoundary, true);
  const next = latestCompletedOverReview(ball(match, { extras: { wide: 1 } }))!;
  assert.equal(next.boundaryScore.runs, 8);
  assert.equal(next.atBoundary, false);
});

test("a corrected or undone ball invalidates old comparisons", () => {
  let match = fixture(5);
  for (let i = 0; i < 5; i++) match = ball(match, { batterRuns: 1 });
  const review = latestCompletedOverReview(match)!;
  assert.equal(review.legalBalls, 5);
  assert.equal(review.netRuns, 5);
  const corrected = correctDelivery(match, currentInnings(match).deliveries[0]!.id, {
    batterRuns: 2,
  });
  assert.ok("match" in corrected);
  const changed = latestCompletedOverReview(corrected.match)!;
  assert.equal(changed.netRuns, 6);
  assert.notEqual(changed.key, review.key);
  assert.equal(latestCompletedOverReview(undoLastDelivery(match)), null);
});

test("invalid delivery identities or labels cannot produce a verified comparison", () => {
  let match = fixture();
  for (let i = 0; i < 6; i++) match = ball(match);
  const innings = currentInnings(match);
  const bad = { ...innings, deliveries: [...innings.deliveries, innings.deliveries[0]!] };
  assert.equal(latestCompletedOverReview({ ...match, innings: [bad] }), null);
  assert.equal(
    latestCompletedOverReview({ ...match, settings: { ...match.settings, ballsPerOver: 0 } }),
    null,
  );
});

test("independent tally comparisons never treat missing or malformed totals as confirmation", () => {
  const score = { runs: 23, wickets: 2, overs: "1.0" };
  assert.equal(compareOverTally(score, "", "2"), "incomplete");
  assert.equal(compareOverTally(score, "23", "2"), "matches");
  assert.equal(compareOverTally(score, "24", "2"), "different");
  assert.equal(compareOverTally(score, "23", "1.5"), "invalid");
  assert.equal(compareOverTally(score, "2e1", "2"), "invalid");
  assert.equal(compareOverTally({ ...score, runs: -5 }, "-5", "2"), "matches");
});
