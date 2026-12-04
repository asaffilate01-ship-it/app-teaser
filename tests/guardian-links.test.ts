import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmedGuardianLink,
  guardianLinkIssue,
  validGuardianRelationship,
} from "../src/lib/guardian-links.ts";

const input = {
  playerId: "player",
  memberId: "member",
  memberStatus: "active",
  relationship: "parent",
  existing: false,
};

test("guardian linking requires a selected player and active member", () => {
  assert.equal(guardianLinkIssue(input), null);
  assert.notEqual(guardianLinkIssue({ ...input, playerId: "" }), null);
  for (const status of ["invited", "suspended", undefined])
    assert.notEqual(guardianLinkIssue({ ...input, memberStatus: status }), null);
});

test("guardian linking rejects invalid relationships and duplicate family links", () => {
  assert.equal(validGuardianRelationship("guardian"), true);
  assert.equal(validGuardianRelationship("carer"), true);
  assert.notEqual(guardianLinkIssue({ ...input, relationship: "owner" }), null);
  assert.notEqual(guardianLinkIssue({ ...input, existing: true }), null);
});

test("link and removal receipts must match the exact club, player, member and relationship", () => {
  const expected = {
    organisation_id: "club",
    player_id: "player",
    user_id: "member",
    relationship: "parent",
  };
  const row = { ...expected, id: "link" };
  assert.equal(confirmedGuardianLink(row, expected, "link"), true);
  assert.equal(confirmedGuardianLink(null, expected), false);
  assert.equal(confirmedGuardianLink(row, expected, "different"), false);
  assert.equal(confirmedGuardianLink({ ...row, user_id: "other" }, expected), false);
  assert.equal(confirmedGuardianLink({ ...row, relationship: "carer" }, expected), false);
  assert.equal(confirmedGuardianLink({ ...row, organisation_id: "other" }, expected), false);
});
