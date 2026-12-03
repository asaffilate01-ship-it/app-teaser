import assert from "node:assert/strict";
import test from "node:test";
import { competitionOverview } from "../src/lib/competition-overview.ts";
import type { FixtureRecord, MatchRecord } from "../src/lib/platform-cloud";

const fixture = (id: string, patch: Partial<FixtureRecord> = {}): FixtureRecord => ({
  id,
  competitionId: "cup",
  homeTeamId: "a",
  awayTeamId: "b",
  groundId: "ground",
  startsAt: "2026-12-01T12:00:00Z",
  status: "scheduled",
  roundName: null,
  result: {},
  ...patch,
});
const now = Date.parse("2026-11-29T06:00:00Z");

test("competition progress distinguishes results, cancellations and scheduling gaps", () => {
  const rows = [
    fixture("signed", { status: "completed", signedOffAt: "2026-11-28T18:00:00Z" }),
    fixture("pending", { status: "abandoned" }),
    fixture("cancelled", { status: "cancelled", startsAt: null, groundId: null }),
    fixture("draft", { status: "draft", startsAt: null, groundId: null }),
    fixture("next"),
    fixture("other", { competitionId: "other" }),
  ];
  const summary = competitionOverview("cup", rows, [], now);
  assert.equal(summary.total, 5);
  assert.equal(summary.teams, 2);
  assert.equal(summary.finished, 2);
  assert.equal(summary.signedOff, 1);
  assert.equal(summary.cancelled, 1);
  assert.deepEqual(
    summary.pendingResults.map((row) => row.id),
    ["pending"],
  );
  assert.deepEqual(
    summary.missingSchedule.map((row) => row.id),
    ["draft"],
  );
  assert.deepEqual(
    summary.missingGround.map((row) => row.id),
    ["draft"],
  );
  assert.deepEqual(
    summary.upcoming.map((row) => row.id),
    ["next"],
  );
});

test("next fixtures are chronological and live counts stay within the selected competition", () => {
  const rows = [
    fixture("later", { startsAt: "2026-12-03T12:00:00Z" }),
    fixture("earlier"),
    fixture("invalid", { startsAt: "invalid" }),
    fixture("past", { startsAt: "2026-11-01T12:00:00Z" }),
  ];
  const matches = [
    { id: "live", competitionId: "cup", status: "live" },
    { id: "break", competitionId: "cup", status: "innings_break" },
    { id: "other", competitionId: "other", status: "live" },
  ] as MatchRecord[];
  const summary = competitionOverview("cup", rows, matches, now);
  assert.deepEqual(
    summary.upcoming.map((row) => row.id),
    ["earlier", "later"],
  );
  assert.deepEqual(
    summary.liveMatches.map((row) => row.id),
    ["live", "break"],
  );
  assert.deepEqual(
    summary.missingSchedule.map((row) => row.id),
    ["invalid"],
  );
});

test("competition readiness identifies missing rule versions and past scheduled starts", () => {
  const rows = [
    fixture("missing", { ruleVersionId: null }),
    fixture("past", { startsAt: "2026-11-28T10:00:00Z", ruleVersionId: "rules" }),
    fixture("live", {
      startsAt: "2026-11-28T10:00:00Z",
      status: "live",
      ruleVersionId: "rules",
    }),
    fixture("done", { status: "completed", ruleVersionId: null }),
    fixture("other", { competitionId: "other", ruleVersionId: null }),
  ];
  const summary = competitionOverview("cup", rows, [], now);
  assert.deepEqual(
    summary.missingRule.map((row) => row.id),
    ["missing"],
  );
  assert.deepEqual(
    summary.pastScheduled.map((row) => row.id),
    ["past"],
  );
});
