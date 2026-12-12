import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmUmpirePayment,
  requireUmpireReceipt,
  umpireAvailabilityId,
} from "../src/lib/umpire-evidence.ts";

test("a zero-row response is not a confirmed write", () => {
  assert.throws(() => requireUmpireReceipt(null), /could not be confirmed/);
  assert.throws(() => requireUmpireReceipt(undefined), /could not be confirmed/);
  assert.deepEqual(requireUmpireReceipt({ id: "appointment" }), { id: "appointment" });
  assert.equal(requireUmpireReceipt(0), 0);
  assert.equal(requireUmpireReceipt(false), false);
});

test("payment confirmation requires the requested appointment and recorded status", () => {
  const row = { id: "a", payment_status: "paid" };
  assert.doesNotThrow(() => confirmUmpirePayment(row, "a", "paid"));
  assert.throws(() => confirmUmpirePayment(row, "b", "paid"), /could not be verified/);
  assert.throws(() => confirmUmpirePayment(row, "a", "approved"), /could not be verified/);
  assert.throws(() => confirmUmpirePayment(null, "a", "paid"), /could not be verified/);
});

test("availability keys distinguish accounts and dates", () => {
  const first = { user_id: "a", day: "2026-12-10" };
  assert.equal(umpireAvailabilityId(first), umpireAvailabilityId({ ...first }));
  assert.notEqual(umpireAvailabilityId(first), umpireAvailabilityId({ ...first, user_id: "b" }));
  assert.notEqual(
    umpireAvailabilityId(first),
    umpireAvailabilityId({ ...first, day: "2026-12-11" }),
  );
});
