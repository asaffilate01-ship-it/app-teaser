import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmedFeePayment,
  confirmedFeeWaiver,
  type FeePaymentRequest,
} from "../src/lib/fee-payment-receipt.ts";
import { feeTotals } from "../src/lib/club-office.ts";

const payment: FeePaymentRequest = {
  id: "receipt-1",
  organisation_id: "club",
  charge_id: "charge",
  amount_minor: 1250,
  method: "bank_transfer",
  reference: "BANK-123",
};

test("a retried payment must match the exact request identity and financial fields", () => {
  assert.equal(confirmedFeePayment(payment, payment), true);
  assert.equal(confirmedFeePayment(null, payment), false);
  assert.equal(confirmedFeePayment({ ...payment, id: "other" }, payment), false);
  assert.equal(confirmedFeePayment({ ...payment, organisation_id: "other" }, payment), false);
  assert.equal(confirmedFeePayment({ ...payment, charge_id: "other" }, payment), false);
  assert.equal(confirmedFeePayment({ ...payment, amount_minor: 1251 }, payment), false);
  assert.equal(confirmedFeePayment({ ...payment, method: "cash" }, payment), false);
  assert.equal(confirmedFeePayment({ ...payment, reference: null }, payment), false);
});

test("a confirmed balance waiver preserves the recorded amount collected", () => {
  const charge = { id: "charge", organisation_id: "club", paid_minor: 1250 };
  const row = { ...charge, status: "waived", waived_reason: "Approved adjustment" };
  assert.equal(confirmedFeeWaiver(row, charge, "Approved adjustment"), true);
  assert.equal(confirmedFeeWaiver(null, charge, "Approved adjustment"), false);
  assert.equal(confirmedFeeWaiver({ ...row, paid_minor: 0 }, charge, "Approved adjustment"), false);
  assert.equal(
    confirmedFeeWaiver({ ...row, status: "paid" }, charge, "Approved adjustment"),
    false,
  );
  assert.equal(
    confirmedFeeWaiver({ ...row, organisation_id: "other" }, charge, "Approved adjustment"),
    false,
  );
});

test("partially paid waived charges keep collections but remove the outstanding balance", () => {
  assert.deepEqual(
    feeTotals(
      [
        {
          amountMinor: 3000,
          paidMinor: 1250,
          currency: "GBP",
          status: "waived",
          dueOn: "2026-01-01",
        },
        {
          amountMinor: 1000,
          paidMinor: 250,
          currency: "GBP",
          status: "part_paid",
          dueOn: "2026-01-01",
        },
        { amountMinor: 5000, paidMinor: 5000, currency: "PKR", status: "paid", dueOn: null },
      ],
      "2026-11-30",
    ),
    [
      { currency: "GBP", billed: 2250, paid: 1500, outstanding: 750, overdue: 750 },
      { currency: "PKR", billed: 5000, paid: 5000, outstanding: 0, overdue: 0 },
    ],
  );
});
