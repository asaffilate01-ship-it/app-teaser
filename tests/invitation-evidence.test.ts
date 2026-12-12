import assert from "node:assert/strict";
import test from "node:test";
import {
  eligibleInvitationTeams,
  invitationSearchKey,
  invitationSummary,
  matchesInvitationFilter,
  readInvitationCount,
  requireInvitationCount,
} from "../src/lib/invitation-evidence.ts";

test("search identity changes with competition, country or query", () => {
  const key = invitationSearchKey("a", "nets", "GB");
  assert.equal(key, invitationSearchKey("a", " nets ", "GB"));
  assert.notEqual(key, invitationSearchKey("b", "nets", "GB"));
  assert.notEqual(key, invitationSearchKey("a", "nets", "PK"));
  assert.notEqual(key, invitationSearchKey("a", "club", "GB"));
});

test("only distinct local teams can be submitted from the current roster", () => {
  assert.deepEqual(
    eligibleInvitationTeams(
      ["local", "external", "removed", "local"],
      [{ id: "local" }, { id: "external", external: true }],
    ),
    ["local"],
  );
});

test("zero, null and malformed counts do not confirm an invitation", () => {
  for (const value of [null, undefined, 0, -1, 1.5, NaN, "1"]) {
    assert.throws(() => requireInvitationCount(value), /Invitation count|No new invitations/);
  }
  assert.equal(requireInvitationCount(2), 2);
});

test("RPC count parsing retains zero but rejects coercion", () => {
  assert.equal(readInvitationCount(0), 0);
  assert.equal(readInvitationCount(3), 3);
  for (const value of [true, false, "2", "", null, undefined, Infinity, 1.5, -1]) {
    assert.throws(() => readInvitationCount(value), /count could not be verified/);
  }
});

test("invitation counts and filters keep unknown statuses visible only under All", () => {
  const statuses = ["pending", "accepted", "withdrawn", "declined", "unrecognized"];
  assert.deepEqual(invitationSummary(statuses.map((status) => ({ status }))), {
    pending: 1,
    accepted: 1,
    closed: 2,
    unknown: 1,
  });
  assert.deepEqual(
    statuses.filter((status) => matchesInvitationFilter(status, "closed")),
    ["withdrawn", "declined"],
  );
  assert.equal(matchesInvitationFilter("unrecognized", "all"), true);
  assert.equal(matchesInvitationFilter("unrecognized", "accepted"), false);
});
