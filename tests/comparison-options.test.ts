import assert from "node:assert/strict";
import test from "node:test";
import { comparisonOversLabel, uniqueComparisonOptions } from "../src/lib/comparison-options.ts";

test("comparison options preserve unique records and reject ambiguous IDs", () => {
  const rows = [
    { id: "first", label: "A" },
    { id: "second", label: "B" },
  ];
  assert.equal(uniqueComparisonOptions(rows), rows);
  assert.deepEqual(uniqueComparisonOptions([]), []);
  assert.equal(uniqueComparisonOptions([...rows, { id: "first", label: "C" }]), null);
  assert.equal(uniqueComparisonOptions([{ id: " " }]), null);
  assert.equal(uniqueComparisonOptions([{ id: "" }]), null);
});

test("match length distinguishes scheduled overs from actual play", () => {
  assert.equal(
    comparisonOversLabel({ settings: { oversPerInnings: 20 } }),
    "20 scheduled overs per innings",
  );
  assert.equal(
    comparisonOversLabel({ settings: { oversPerInnings: 50 } }),
    "50 scheduled overs per innings",
  );
});

test("missing or invalid match length is not guessed", () => {
  for (const value of [null, 0, -1, 1.5, Infinity, "20", NaN]) {
    assert.equal(
      comparisonOversLabel({ settings: { oversPerInnings: value } }),
      "Scheduled overs unavailable",
    );
  }
  assert.equal(comparisonOversLabel({ settings: [] }), "Scheduled overs unavailable");
  assert.equal(comparisonOversLabel({}), "Scheduled overs unavailable");
});
