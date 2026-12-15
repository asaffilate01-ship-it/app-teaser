import assert from "node:assert/strict";
import test from "node:test";
import {
  entryCode,
  requireTicketAccount,
  splitTicketWallet,
  verifyTicketWallet,
} from "../src/lib/ticket-wallet.ts";

const now = Date.parse("2026-12-14T18:00:00Z");
const ticket = {
  id: "one",
  startsAt: "2026-12-14T19:00:00Z",
  status: "confirmed" as const,
  checkedInAt: null,
  code: "ABCDE12345",
};

test("wallet requires the expected authenticated account", () => {
  assert.doesNotThrow(() => requireTicketAccount("account-a", "account-a"));
  assert.throws(() => requireTicketAccount("account-b", "account-a"));
  assert.throws(() => requireTicketAccount(undefined, "account-a"));
});

test("invalid or duplicate wallet rows do not become a successful empty response", () => {
  assert.doesNotThrow(() => verifyTicketWallet([]));
  assert.throws(() => verifyTicketWallet(null));
  assert.throws(() => verifyTicketWallet([ticket, ticket]));
  assert.throws(() => verifyTicketWallet([{ ...ticket, startsAt: "invalid" }]));
  assert.throws(() => verifyTicketWallet([{ ...ticket, status: "paid" }]));
});

test("wallet separates upcoming and pending orders from used, rejected and past tickets", () => {
  const result = splitTicketWallet(
    [
      ticket,
      { ...ticket, id: "pending", status: "pending" },
      { ...ticket, id: "used", checkedInAt: "2026-12-14T17:00:00Z" },
      { ...ticket, id: "rejected", status: "rejected" },
      { ...ticket, id: "cancelled", status: "cancelled" },
      { ...ticket, id: "past", startsAt: "2026-12-14T10:00:00Z" },
    ],
    now,
  );
  assert.deepEqual(
    result.active.map((row) => row.id),
    ["one", "pending"],
  );
  assert.equal(result.history.length, 4);
});

test("only a valid unused confirmed code is displayed for entry", () => {
  assert.equal(entryCode(ticket), "ABCDE12345");
  assert.equal(entryCode({ ...ticket, status: "cancelled" }), null);
  assert.equal(entryCode({ ...ticket, status: "pending" }), null);
  assert.equal(entryCode({ ...ticket, checkedInAt: "2026-12-14T17:00:00Z" }), null);
  assert.equal(entryCode({ ...ticket, code: "not a code" }), null);
});
