import assert from "node:assert/strict";
import test from "node:test";
import {
  keyedAnalysisMediaLink,
  requireAnalysisMediaScope,
  requireSameAnalysisMediaLink,
} from "../src/lib/analysis-media-link.ts";

const link = {
  delivery_id: "delivery",
  asset_id: "asset",
  offset_start_ms: 0,
  offset_end_ms: 1000,
};
const allowed = new Set(["delivery"]);

test("media link identity distinguishes delivery and camera asset", () => {
  const key = keyedAnalysisMediaLink(link, allowed).id;
  assert.equal(key, JSON.stringify(["delivery", "asset"]));
  assert.notEqual(key, keyedAnalysisMediaLink({ ...link, asset_id: "other" }, allowed).id);
  assert.notEqual(
    key,
    keyedAnalysisMediaLink({ ...link, delivery_id: "other" }, new Set(["other"])).id,
  );
});

test("invalid clip offsets or foreign deliveries are rejected", () => {
  for (const patch of [
    { delivery_id: "foreign" },
    { asset_id: "" },
    { offset_start_ms: -1 },
    { offset_end_ms: 0 },
    { offset_end_ms: 1.5 },
    { offset_end_ms: Infinity },
  ]) {
    assert.throws(() => keyedAnalysisMediaLink({ ...link, ...patch }, allowed));
  }
});

test("playback requires the exact selected link and cut", () => {
  assert.doesNotThrow(() => requireSameAnalysisMediaLink(link, { ...link }));
  assert.throws(() => requireSameAnalysisMediaLink(link, null));
  assert.throws(() => requireSameAnalysisMediaLink(link, { ...link, asset_id: "other" }));
  assert.throws(() => requireSameAnalysisMediaLink(link, { ...link, offset_end_ms: 2000 }));
});

test("recording scope must match the club, camera room and match", () => {
  const asset = { id: "asset", organisation_id: "club", room_id: "room" };
  const room = { id: "room", match_id: "match" };
  assert.doesNotThrow(() => requireAnalysisMediaScope(asset, room, "asset", "club", "match"));
  assert.throws(() => requireAnalysisMediaScope(asset, room, "asset", "other", "match"));
  assert.throws(() => requireAnalysisMediaScope(asset, room, "asset", "club", "other"));
  assert.throws(() =>
    requireAnalysisMediaScope(asset, { ...room, id: "other" }, "asset", "club", "match"),
  );
  assert.throws(() => requireAnalysisMediaScope(null, room, "asset", "club", "match"));
  assert.throws(() => requireAnalysisMediaScope(asset, null, "asset", "club", "match"));
});
