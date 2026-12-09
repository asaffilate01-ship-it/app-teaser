import assert from "node:assert/strict";
import test from "node:test";
import {
  currentDutyEvidence,
  mayFollowRemoteScore,
  parseDutyEvidence,
  scorerDutyDisposition,
  type ScopedDutyEvidence,
} from "../src/lib/scoring-duty-scope.ts";

test("cloud duties are scoped to both match and account", () => {
  const entry: ScopedDutyEvidence = {
    matchId: "match-a",
    userId: "user-a",
    evidence: { duties: ["lead"], team: [] },
    source: "cached",
    error: null,
  };
  assert.equal(currentDutyEvidence(entry, "match-a", "user-a"), entry);
  assert.equal(currentDutyEvidence(entry, "match-b", "user-a"), null);
  assert.equal(currentDutyEvidence(entry, "match-a", "user-b"), null);
  assert.equal(currentDutyEvidence(entry, "match-a", null), null);
});

test("unverified cloud duties do not grant lead access or follower replacement", () => {
  const unknown = scorerDutyDisposition("cloud", null);
  assert.equal(unknown.access.recordBalls, false);
  assert.equal(unknown.follower, false);
  assert.equal(scorerDutyDisposition(null, null).access.recordBalls, true);
  assert.equal(scorerDutyDisposition("cloud", ["lead"]).access.recordBalls, true);
  assert.equal(scorerDutyDisposition("cloud", ["bowling"]).follower, true);
  assert.equal(mayFollowRemoteScore(true, 0), true);
  assert.equal(mayFollowRemoteScore(true, 1), false);
  assert.equal(mayFollowRemoteScore(true, null), false);
  assert.equal(mayFollowRemoteScore(false, 0), false);
});

test("invalid saved duty records cannot restore scoring controls", () => {
  assert.equal(parseDutyEvidence({ duties: ["invalid"], team: [] }), null);
  assert.equal(parseDutyEvidence({ duties: ["lead"], team: [{ userId: "a" }] }), null);
  assert.deepEqual(parseDutyEvidence({ duties: ["lead", "lead"], team: [] }), {
    duties: ["lead"],
    team: [],
  });
  assert.deepEqual(parseDutyEvidence({ duties: [], team: [] }), { duties: [], team: [] });
});
