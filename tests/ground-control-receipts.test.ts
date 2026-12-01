import assert from "node:assert/strict";
import test from "node:test";
import {
  groundReplayConfirmed,
  groundSettingsMatch,
  readRecordedGroundControl,
  readReplayCandidates,
} from "../src/lib/ground-control-receipts.ts";

const row = {
  mode: "auto",
  pages: ["score", "batting"],
  interval_seconds: 15,
  manual_page: "score",
  replays: "manual",
  show_names: false,
  replay_delivery_id: null,
  replay_requested_at: null,
};
const recorded = readRecordedGroundControl(row);

test("operator settings require a valid stored record, not public display defaults", () => {
  assert.equal(recorded.intervalSeconds, 15);
  assert.deepEqual(recorded.pages, ["score", "batting"]);
  for (const patch of [
    { mode: "unknown" },
    { pages: [] },
    { pages: ["score", "score"] },
    { pages: ["score", "private"] },
    { interval_seconds: 0 },
    { interval_seconds: 121 },
    { show_names: "false" },
    { replay_requested_at: "unknown" },
  ]) {
    assert.throws(() => readRecordedGroundControl({ ...row, ...patch }));
  }
  assert.throws(() => readRecordedGroundControl(null));
});

test("settings confirmation requires the requested rotation, replay mode and privacy state", () => {
  assert.equal(groundSettingsMatch(null, recorded), false);
  assert.equal(groundSettingsMatch(recorded, recorded), true);
  assert.equal(groundSettingsMatch(recorded, { ...recorded, showNames: true }), false);
  assert.equal(groundSettingsMatch(recorded, { ...recorded, replays: "off" }), false);
  assert.equal(groundSettingsMatch(recorded, { ...recorded, pages: ["score"] }), false);
  assert.equal(groundSettingsMatch(recorded, { ...recorded, intervalSeconds: 30 }), false);
});

test("a replay receipt requires the selected delivery and a new recorded request timestamp", () => {
  const next = {
    ...recorded,
    replayDeliveryId: "delivery",
    replayRequestedAt: "2026-12-01T08:00:00Z",
  };
  assert.equal(groundReplayConfirmed(recorded, next, "delivery"), true);
  assert.equal(groundReplayConfirmed(next, next, "delivery"), false);
  assert.equal(groundReplayConfirmed(recorded, next, "other"), false);
  assert.equal(groundReplayConfirmed(recorded, null, "delivery"), false);
  assert.equal(groundReplayConfirmed(recorded, { ...next, replays: "off" }, "delivery"), false);
});

test("replay candidate validation distinguishes no eligible deliveries from unavailable data", () => {
  const candidate = {
    id: "delivery",
    sequence: 8,
    over_number: 1,
    ball_in_over: 2,
    occurred_at: "2026-12-01T08:00:00Z",
    wicket: false,
    batter_runs: 4,
  };
  assert.deepEqual(readReplayCandidates([]), []);
  assert.deepEqual(readReplayCandidates([candidate]), [candidate]);
  assert.throws(() => readReplayCandidates(null));
  assert.throws(() => readReplayCandidates([candidate, candidate]));
  assert.throws(() => readReplayCandidates([{ ...candidate, batter_runs: 3 }]));
  assert.throws(() => readReplayCandidates([{ ...candidate, occurred_at: "unknown" }]));
});
