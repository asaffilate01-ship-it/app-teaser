import assert from "node:assert/strict";
import test from "node:test";
import {
  filterPayoutEstimates,
  payoutEstimatesCsv,
  readPayoutEstimates,
} from "../src/lib/payout-estimates.ts";

const record = {
  organisation_id: "club-a",
  organisation_name: "Riverside Club",
  currency: "GBP",
  plays: 42,
  estimated_earnings: 12.345,
};

test("payout estimates preserve recorded precision and accept numeric strings", () => {
  const rows = readPayoutEstimates([
    { ...record, plays: "42", estimated_earnings: "12.345" },
    { ...record, currency: "PKR", estimated_earnings: 0 },
  ]);
  assert.deepEqual(rows[0], record);
  assert.equal(rows[1]?.estimated_earnings, 0);
  assert.deepEqual(readPayoutEstimates([]), []);
});

test("unavailable, duplicated and malformed financial records do not become zero estimates", () => {
  for (const value of [
    null,
    {},
    [record, record],
    [{ ...record, plays: -1 }],
    [{ ...record, plays: 1.5 }],
    [{ ...record, estimated_earnings: null }],
    [{ ...record, estimated_earnings: Infinity }],
    [{ ...record, estimated_earnings: "" }],
    [{ ...record, currency: "invalid" }],
  ]) {
    assert.throws(() => readPayoutEstimates(value));
  }
});

test("payout filters keep currencies separate and search organisations", () => {
  const rows = readPayoutEstimates([
    record,
    { ...record, currency: "PKR" },
    { ...record, organisation_id: "club-b", organisation_name: "Other club" },
  ]);
  assert.deepEqual(filterPayoutEstimates(rows, " RIVERSIDE ", "GBP"), [record]);
  assert.equal(filterPayoutEstimates(rows, "", "PKR").length, 1);
  assert.equal(filterPayoutEstimates(rows, "", "USD").length, 0);
});

test("estimated payout CSV keeps dates and protects spreadsheet text cells", () => {
  const rows = readPayoutEstimates([{ ...record, organisation_name: " =SUM(1,2)" }]);
  const csv = payoutEstimatesCsv(rows, "2026-11-01", "2026-11-30");
  assert.ok(csv.includes("Estimated earnings"));
  assert.ok(csv.includes(`"' =SUM(1,2)",GBP,42,12.345,2026-11-01,2026-11-30`));
});
