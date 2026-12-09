import assert from "node:assert/strict";
import test from "node:test";
import {
  localMatchCounts,
  localMatchList,
  localRemovalProblem,
  type LocalMatchEntry,
} from "../src/lib/local-match-library.ts";

const match = (
  id: string,
  status: LocalMatchEntry["status"],
  updatedAt: string,
  name: string,
): LocalMatchEntry => ({
  id,
  status,
  updatedAt,
  settings: { ground: "Main ground", format: "T20" },
  teams: [{ name }, { name: "Riverside" }],
});
const fixtures = [
  match("private-id", "completed", "2026-12-09T12:00:00Z", "South"),
  match("restored-one", "innings-break", "2026-12-08T10:00:00Z", "North"),
  match("active", "live", "2026-12-07T10:00:00Z", "East"),
];

test("local match library searches team and venue labels without indexing match IDs", () => {
  assert.deepEqual(localMatchCounts(fixtures), { all: 3, active: 2, completed: 1, restored: 1 });
  assert.deepEqual(localMatchList(fixtures, "NORTH ground", "all", "recent"), [fixtures[1]]);
  assert.deepEqual(localMatchList(fixtures, "private-id", "all", "recent"), []);
  assert.deepEqual(localMatchList(fixtures, "", "restored", "recent"), [fixtures[1]]);
  assert.deepEqual(localMatchList(fixtures, "", "completed", "recent"), [fixtures[0]]);
});

test("active-first sorting is non-mutating and keeps innings breaks ahead of completed matches", () => {
  assert.deepEqual(localMatchList(fixtures, "", "all", "active-first"), [
    fixtures[1],
    fixtures[2],
    fixtures[0],
  ]);
  assert.deepEqual(localMatchList(fixtures, "", "all", "oldest"), [...fixtures].reverse());
  assert.equal(fixtures[0]?.id, "private-id");
});

test("local removal fails closed on unsaved, unreadable or pending scoring", () => {
  assert.equal(localRemovalProblem(true, 0), null);
  assert.match(localRemovalProblem(false, 0) ?? "", /save/);
  assert.match(localRemovalProblem(true, null) ?? "", /queue/);
  assert.match(localRemovalProblem(true, 2) ?? "", /unsent/);
  assert.match(localRemovalProblem(true, NaN) ?? "", /queue/);
});
