import assert from "node:assert/strict";
import test from "node:test";
import {
  readInsightDelivery,
  readInsightInnings,
  readInsightMatchRevision,
  verifyInsightRevision,
} from "../src/lib/insight-records.ts";
import { InsightProgressError } from "../src/lib/insight-progress.ts";

const delivery = {
  id: "ball",
  innings_id: "innings",
  sequence: 3,
  over_number: 0,
  legal_ball: true,
  batter_runs: 4,
  total_runs: 4,
  extras: {},
  wicket: false,
  dismissal: null,
  striker_id: "batter",
  non_striker_id: "partner",
  bowler_id: "bowler",
  fielding_zone: "Cover",
};

test("delivery evidence preserves gross runs, valid extras and missing shot-map coverage", () => {
  const { ball } = readInsightDelivery(delivery);
  assert.equal(ball.batterRuns, 4);
  assert.equal(ball.wide, 0);
  assert.equal(ball.fieldZone, "Cover");
  assert.equal(ball.wicketPenalty, undefined);
  const extra = readInsightDelivery({
    ...delivery,
    extras: { noBall: "1" },
    legal_ball: false,
    total_runs: 5,
    fielding_zone: "unknown",
  });
  assert.equal(extra.ball.noBall, 1);
  assert.equal(extra.ball.legal, false);
  assert.equal(extra.ball.fieldZone, "Not recorded");
});

test("malformed deliveries cannot be silently interpreted as zero runs or legal balls", () => {
  for (const patch of [
    { batter_runs: -1 },
    { batter_runs: null },
    { total_runs: 3 },
    { over_number: 10001 },
    { sequence: 0 },
    { legal_ball: "false" },
    { extras: { wide: "oops" } },
    { extras: { bye: -2 } },
    { extras: [] },
    { striker_id: null },
    { wicket: true },
    { dismissal: { type: "bowled", batterId: "batter" } },
    { wicket: true, dismissal: { type: "unknown", batterId: "batter" } },
    { wicket: true, dismissal: { type: "run-out", batterId: "other" } },
  ]) {
    assert.throws(() => readInsightDelivery({ ...delivery, ...patch }), InsightProgressError);
  }
  const wicket = readInsightDelivery({
    ...delivery,
    wicket: true,
    dismissal: { type: "run-out", batterId: "partner" },
  });
  assert.equal(wicket.ball.dismissedId, "partner");
});

test("normalized innings totals must match recorded gross runs, wickets and legal balls", () => {
  const balls = [readInsightDelivery(delivery).ball];
  const innings = {
    id: "innings",
    innings_number: 1,
    batting_team_id: "home",
    bowling_team_id: "away",
    target: null,
    runs: 4,
    wickets: 0,
    legal_balls: 1,
  };
  assert.deepEqual(readInsightInnings(innings, balls, "home", "away").balls, balls);
  for (const patch of [
    { runs: 3 },
    { wickets: 1 },
    { legal_balls: 0 },
    { batting_team_id: "other" },
    { bowling_team_id: "home" },
    { target: "bad" },
  ]) {
    assert.throws(
      () => readInsightInnings({ ...innings, ...patch }, balls, "home", "away"),
      InsightProgressError,
    );
  }
});

test("changed match revisions cannot be presented as one verified snapshot", () => {
  const match = {
    id: "match",
    updated_at: "2026-12-01T08:00:00Z",
    home_team_id: "home",
    away_team_id: "away",
    status: "live",
    live_state: { runs: 4 },
  };
  const before = readInsightMatchRevision(match, "match");
  assert.doesNotThrow(() =>
    verifyInsightRevision(before, readInsightMatchRevision(match, "match")),
  );
  for (const patch of [
    { updated_at: "2026-12-01T08:00:01Z" },
    { status: "completed" },
    { live_state: { runs: 5 } },
  ]) {
    assert.throws(
      () =>
        verifyInsightRevision(before, readInsightMatchRevision({ ...match, ...patch }, "match")),
      InsightProgressError,
    );
  }
  assert.throws(() => readInsightMatchRevision(match, "other"), InsightProgressError);
});

test("revision comparison ignores nested object key order but preserves array order", () => {
  const before = {
    id: "match",
    updatedAt: "2026-12-01T08:00:00Z",
    home: "home",
    away: "away",
    status: "live",
    state: {
      runs: 4,
      progress: [
        { over: 1, balls: 6 },
        { over: 2, balls: 1 },
      ],
    },
  };
  assert.doesNotThrow(() =>
    verifyInsightRevision(before, {
      ...before,
      state: {
        progress: [
          { balls: 6, over: 1 },
          { balls: 1, over: 2 },
        ],
        runs: 4,
      },
    }),
  );
  assert.throws(
    () =>
      verifyInsightRevision(before, {
        ...before,
        state: { ...before.state, progress: [...before.state.progress].reverse() },
      }),
    InsightProgressError,
  );
});

test("legal-ball evidence must agree with wide and no-ball extras", () => {
  for (const extras of [{ wide: 1 }, { noBall: 1 }]) {
    const illegal = {
      ...delivery,
      extras,
      legal_ball: false,
      total_runs: 5,
    };
    assert.equal(readInsightDelivery(illegal).ball.legal, false);
    assert.throws(
      () => readInsightDelivery({ ...illegal, legal_ball: true }),
      InsightProgressError,
    );
  }
  assert.throws(
    () => readInsightDelivery({ ...delivery, legal_ball: false }),
    InsightProgressError,
  );
  assert.equal(
    readInsightDelivery({ ...delivery, extras: { bye: 1 }, total_runs: 5 }).ball.legal,
    true,
  );
});
