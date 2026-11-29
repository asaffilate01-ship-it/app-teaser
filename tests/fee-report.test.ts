import assert from "node:assert/strict";
import test from "node:test";
import { feeReportCsv, filterFeeReport, type FeeReportRow } from "../src/lib/fee-report.ts";

const row = (id: string, patch: Partial<FeeReportRow> = {}): FeeReportRow => ({
  id,
  playerName: "Alex Player",
  description: "Season fee",
  currency: "GBP",
  amountMinor: 10000,
  paidMinor: 2500,
  status: "part_paid",
  dueOn: "2026-11-01",
  ...patch,
});

test("fee register combines search, currency and payment status", () => {
  const records = [
    row("a"),
    row("b", { currency: "PKR" }),
    row("c", { playerName: "Another Player", status: "paid", paidMinor: 10000 }),
    row("d", { dueOn: "2026-12-01" }),
    row("e", { status: "waived" }),
  ];
  const today = "2026-11-28";
  assert.deepEqual(
    filterFeeReport(records, "overdue", "GBP", " ALEX ", today).map((item) => item.id),
    ["a"],
  );
  assert.deepEqual(
    filterFeeReport(records, "owed", "GBP", "", today).map((item) => item.id),
    ["a", "d"],
  );
  assert.deepEqual(
    filterFeeReport(records, "paid", "", "", today).map((item) => item.id),
    ["c"],
  );
  assert.deepEqual(
    filterFeeReport(records, "waived", "", "", today).map((item) => item.id),
    ["e"],
  );
  assert.equal(filterFeeReport(records, "all", "", "not found", today).length, 0);
});

test("fee export uses exact major units and respects waived charges", () => {
  const csv = feeReportCsv([
    row("a", { amountMinor: 10001, paidMinor: 2500 }),
    row("b", { currency: "JPY", amountMinor: 1000, paidMinor: 25 }),
    row("c", { status: "waived" }),
  ]);
  assert.match(csv, /GBP,100\.01,25\.00,75\.01,part_paid/);
  assert.match(csv, /JPY,1000,25,975,part_paid/);
  assert.match(csv, /GBP,100\.00,25\.00,0\.00,waived/);
});

test("fee exports neutralise formula-like text and leave invalid amounts blank", () => {
  const csv = feeReportCsv([
    row("a", { playerName: " =1+1", description: "@SUM(1)", amountMinor: NaN }),
  ]);
  assert.match(csv, /' =1\+1,'@SUM\(1\),GBP,,25\.00,,part_paid/);
});
