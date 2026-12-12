import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmInvitationResponse,
  invitationResponseTeams,
  invitationTeamLimit,
} from "../src/lib/invitation-response.ts";

test("accepted entries must contain between one and twelve distinct teams", () => {
  const teams = Array.from({ length: invitationTeamLimit }, (_, i) => `team-${i}`);
  assert.deepEqual(invitationResponseTeams(true, [...teams, teams[0]!]), teams);
  assert.throws(() => invitationResponseTeams(true, []), /Select between/);
  assert.throws(() => invitationResponseTeams(true, [...teams, "extra"]), /Select between/);
  assert.throws(() => invitationResponseTeams(true, [" "]), /Select between/);
  assert.deepEqual(invitationResponseTeams(false, teams), []);
});

test("acceptance confirms exact invitation and unordered team set", () => {
  const receipt = { id: "invite", status: "accepted", team_ids: ["b", "a"] };
  assert.doesNotThrow(() => confirmInvitationResponse(receipt, "invite", "accepted", ["a", "b"]));
  assert.throws(
    () => confirmInvitationResponse(receipt, "other", "accepted", ["a", "b"]),
    /could not be verified/,
  );
  for (const team_ids of [["a"], ["a", "a"], ["a", "c"], null, "a,b"]) {
    assert.throws(
      () => confirmInvitationResponse({ ...receipt, team_ids }, "invite", "accepted", ["a", "b"]),
      /could not be verified/,
    );
  }
});

test("declines and withdrawals require the matching recorded status, not row absence", () => {
  assert.doesNotThrow(() =>
    confirmInvitationResponse({ id: "i", status: "declined" }, "i", "declined"),
  );
  assert.doesNotThrow(() =>
    confirmInvitationResponse({ id: "i", status: "withdrawn" }, "i", "withdrawn"),
  );
  assert.throws(() => confirmInvitationResponse(null, "i", "declined"), /could not be verified/);
  assert.throws(
    () => confirmInvitationResponse({ id: "i", status: "pending" }, "i", "withdrawn"),
    /could not be verified/,
  );
});
