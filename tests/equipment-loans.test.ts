import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmedEquipmentReturn,
  equipmentIssue,
  loanStatus,
  returnCondition,
} from "../src/lib/equipment-loans.ts";

const today = "2026-12-04";
const item = { active: true, loanable: true, stock: 5 };

test("loan preflight rejects inactive items, invalid quantities and insufficient stock", () => {
  assert.equal(equipmentIssue(item, [], 2, today, today), null);
  assert.notEqual(equipmentIssue({ ...item, active: false }, [], 1, null, today), null);
  assert.notEqual(equipmentIssue(item, [], 1.5, null, today), null);
  assert.notEqual(equipmentIssue(item, [{ quantity: 4, returnedAt: null }], 2, null, today), null);
});

test("return deadlines must be real dates and cannot be in the past", () => {
  for (const due of ["2026-12-03", "2027-02-30", "invalid"])
    assert.notEqual(equipmentIssue(item, [], 1, due, today), null);
  assert.equal(equipmentIssue(item, [], 1, null, today), null);
});

test("loan status distinguishes overdue and returned equipment", () => {
  assert.equal(loanStatus({ returned_at: null, due_back_on: today }, today), "out");
  assert.equal(loanStatus({ returned_at: null, due_back_on: "2026-12-03" }, today), "overdue");
  assert.equal(loanStatus({ returned_at: today, due_back_on: null }, today), "returned");
});

test("dismissing or leaving the condition prompt blank is not a return", () => {
  assert.equal(returnCondition(null), null);
  assert.equal(returnCondition(" "), null);
  assert.equal(returnCondition("x".repeat(1001)), null);
  assert.equal(returnCondition(" Good condition "), "Good condition");
});

test("return confirmation requires the exact club, player, item and condition", () => {
  const previous = {
    id: "loan",
    organisation_id: "club",
    player_id: "player",
    item_id: "kit",
    quantity: 2,
  };
  const row = { ...previous, returned_at: "2026-12-04T12:00:00Z", condition_note: "Good" };
  assert.equal(confirmedEquipmentReturn(row, previous, "Good"), true);
  assert.equal(confirmedEquipmentReturn(null, previous, "Good"), false);
  assert.equal(
    confirmedEquipmentReturn({ ...row, organisation_id: "other" }, previous, "Good"),
    false,
  );
  assert.equal(confirmedEquipmentReturn({ ...row, condition_note: null }, previous, "Good"), false);
});
