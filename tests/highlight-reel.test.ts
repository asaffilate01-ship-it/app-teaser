import assert from "node:assert/strict";
import test from "node:test";
import type { CameraClip } from "../src/lib/camera-review.ts";
import {
  buildHighlightReel,
  curatedReel,
  reelMomentKey,
  reelLength,
  type ReelDelivery,
} from "../src/lib/highlight-reel.ts";

const now = Date.parse("2027-05-01T12:00:00Z");
const clip = (id: string, device: string, start: string, end: string): CameraClip => ({
  id,
  device_id: device,
  started_at: start,
  ended_at: end,
  storage_path: `room/${id}.webm`,
  status: "ready",
  recording_consent: "granted",
  retention_expires_at: "2027-06-01T00:00:00Z",
  blur_mode: "none",
});
const ball = (sequence: number, at: string, extra: Partial<ReelDelivery> = {}): ReelDelivery => ({
  id: `d${sequence}`,
  sequence,
  over_number: 3,
  ball_in_over: sequence,
  occurred_at: at,
  total_runs: 0,
  wicket: false,
  batter_runs: 0,
  striker_id: "bat1",
  bowler_id: "bowl1",
  ...extra,
});

const clips = [
  clip("c1", "cam-a", "2027-05-01T10:00:00Z", "2027-05-01T10:10:00Z"),
  clip("c2", "cam-b", "2027-05-01T10:00:00Z", "2027-05-01T10:10:00Z"),
];
const deliveries = [
  ball(1, "2027-05-01T10:01:00Z", { batter_runs: 4 }),
  ball(2, "2027-05-01T10:02:00Z", { batter_runs: 1 }),
  ball(3, "2027-05-01T10:03:00Z", { batter_runs: 6, striker_id: "bat2" }),
  ball(4, "2027-05-01T10:04:00Z", { wicket: true }),
  ball(5, "2027-05-01T11:00:00Z", { batter_runs: 6 }), // after every recording ended
];

test("boundary reel takes fours and sixes in ball order, 5s either side of the ball", () => {
  const reel = buildHighlightReel({ clips, deliveries, kind: "boundaries", nowMs: now });
  assert.deepEqual(
    reel.map((item) => item.deliveryId),
    ["d1", "d3"],
  );
  assert.equal(reel[0]?.startSeconds, 55);
  assert.equal(reel[0]?.endSeconds, 65);
  assert.equal(reelLength(reel), 20);
});

test("balls no camera was recording are left out", () => {
  const reel = buildHighlightReel({ clips, deliveries, kind: "sixes", nowMs: now });
  assert.deepEqual(
    reel.map((item) => item.deliveryId),
    ["d3"],
  );
});

test("the chosen camera angle is used when it covers the ball", () => {
  const reel = buildHighlightReel({
    clips,
    deliveries,
    kind: "wickets",
    preferDeviceId: "cam-b",
    nowMs: now,
  });
  assert.equal(reel[0]?.deviceId, "cam-b");
});

test("a player's reel has their boundaries, their dismissal and wickets they took", () => {
  const batter = buildHighlightReel({
    clips,
    deliveries,
    kind: "player",
    playerId: "bat1",
    nowMs: now,
  });
  assert.deepEqual(
    batter.map((item) => item.deliveryId),
    ["d1", "d4"],
  );
  const bowler = buildHighlightReel({
    clips,
    deliveries,
    kind: "player",
    playerId: "bowl1",
    nowMs: now,
  });
  assert.deepEqual(
    bowler.map((item) => item.deliveryId),
    ["d4"],
  );
});

test("manual calibration shifts the cut", () => {
  const reel = buildHighlightReel({
    clips,
    deliveries,
    kind: "boundaries",
    offsets: { c1: 2000 },
    nowMs: now,
  });
  assert.equal(reel[0]?.startSeconds, 53);
});

test("recordings without consent are never used", () => {
  const blocked = clips.map((item) => ({ ...item, recording_consent: "withdrawn" }));
  assert.equal(
    buildHighlightReel({ clips: blocked, deliveries, kind: "boundaries", nowMs: now }).length,
    0,
  );
});

test("coach selection includes ordinary balls and only plays explicitly chosen moments", () => {
  const candidates = buildHighlightReel({ clips, deliveries, kind: "review", nowMs: now });
  assert.deepEqual(
    candidates.map((item) => item.deliveryId),
    ["d1", "d2", "d3", "d4"],
  );
  assert.equal(candidates[1]?.tone, "review");
  assert.deepEqual(curatedReel(candidates, clips, []).items, []);
  const selected = [
    reelMomentKey(candidates[3]!, clips[0]!),
    reelMomentKey(candidates[1]!, clips[0]!),
  ];
  const result = curatedReel(candidates, clips, selected);
  assert.equal(result.missing, 0);
  assert.deepEqual(
    result.items.map((item) => item.deliveryId),
    ["d2", "d4"],
  );
});

test("changed source, cut or permission invalidates the complete curated selection", () => {
  const candidates = buildHighlightReel({ clips, deliveries, kind: "review", nowMs: now });
  const selected = candidates.map((item) => reelMomentKey(item, clips[0]!));
  for (const patch of [
    { storage_path: "other.webm" },
    { blur_mode: "people" as const },
    { retention_expires_at: "2027-05-02T00:00:00Z" },
  ]) {
    const changed = [{ ...clips[0]!, ...patch }, clips[1]!];
    const result = curatedReel(candidates, changed, selected);
    assert.equal(result.items.length, 0);
    assert.equal(result.missing, selected.length);
  }
  const shifted = buildHighlightReel({
    clips,
    deliveries,
    kind: "review",
    offsets: { c1: 2000 },
    nowMs: now,
  });
  assert.equal(curatedReel(shifted, clips, selected).items.length, 0);
  const withdrawn = clips.map((item) => ({ ...item, recording_consent: "withdrawn" }));
  const blocked = buildHighlightReel({ clips: withdrawn, deliveries, kind: "review", nowMs: now });
  assert.equal(curatedReel(blocked, withdrawn, selected).items.length, 0);
});

test("ambiguous duplicate recording and delivery identities never create review candidates", () => {
  const reel = buildHighlightReel({
    clips: [...clips, clips[0]!],
    deliveries: [...deliveries, deliveries[0]!],
    kind: "review",
    nowMs: now,
  });
  assert.ok(reel.every((item) => item.clipId === "c2" && item.deliveryId !== "d1"));
  assert.equal(reel.length, 3);
});
