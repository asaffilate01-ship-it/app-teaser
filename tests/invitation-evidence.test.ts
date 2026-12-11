import assert from "node:assert/strict";
import test from "node:test";
import {
  eligibleInvitationTeams,
  invitationSearchKey,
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
    assert.throws(() => requireInvitationCount(value), /No new invitations/);
  }
  assert.equal(requireInvitationCount(2), 2);
});
