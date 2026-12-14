import assert from "node:assert/strict";
import test from "node:test";
import {
  requireAnalysisDeliveryOrder,
  requireAnalysisReadScope,
} from "../src/lib/analysis-read-scope.ts";

const scope = {
  id: "match",
  owner_organisation_id: "club",
  updated_at: "2026-12-14T11:00:00Z",
};

test("analysis scope requires the selected match, owner and unchanged revision", () => {
  assert.equal(requireAnalysisReadScope(scope, "match", "club"), scope.updated_at);
  assert.equal(
    requireAnalysisReadScope(scope, "match", "club", scope.updated_at),
    scope.updated_at,
  );
  assert.throws(() => requireAnalysisReadScope(scope, "other", "club"));
  assert.throws(() => requireAnalysisReadScope(scope, "match", "other"));
  assert.throws(() => requireAnalysisReadScope(null, "match", "club"));
  assert.throws(() => requireAnalysisReadScope({ ...scope, updated_at: "bad" }, "match", "club"));
  assert.throws(() => requireAnalysisReadScope(scope, "match", "club", "2026-12-14T10:00:00Z"));
});

test("delivery order permits gaps but rejects foreign, duplicate and invalid rows", () => {
  const rows = [
    { id: "a", match_id: "match", sequence: 1 },
    { id: "b", match_id: "match", sequence: 3 },
  ];
  assert.doesNotThrow(() => requireAnalysisDeliveryOrder(rows, "match"));
  assert.doesNotThrow(() => requireAnalysisDeliveryOrder([], "match"));
  assert.throws(() => requireAnalysisDeliveryOrder([...rows].reverse(), "match"));
  assert.throws(() => requireAnalysisDeliveryOrder([rows[0]!, { ...rows[1]!, id: "a" }], "match"));
  assert.throws(() => requireAnalysisDeliveryOrder([{ ...rows[0]!, match_id: "other" }], "match"));
  assert.throws(() => requireAnalysisDeliveryOrder([{ ...rows[0]!, sequence: 0 }], "match"));
  assert.throws(() => requireAnalysisDeliveryOrder([{ ...rows[0]!, sequence: 1.5 }], "match"));
});
