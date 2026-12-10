import assert from "node:assert/strict";
import test from "node:test";
import {
  filterTrainingSessions,
  recordedAttendance,
  trainingSessionStatus,
  trainingScheduleCounts,
  trainingSquad,
} from "../src/lib/training-workspace.ts";

const now = Date.parse("2026-11-30T12:00:00Z");
const session = {
  id: "upcoming",
  title: "Batting nets",
  team_id: "u15",
  location: "Indoor school",
  focus: "Footwork",
  starts_at: "2026-12-01T12:00:00Z",
  cancelled_at: null,
};
const past = { ...session, id: "past", starts_at: "2026-11-29T12:00:00Z" };
const cancelled = { ...session, id: "cancelled", cancelled_at: "2026-11-29T12:00:00Z" };
const whole = { ...session, id: "whole", team_id: null };
const teams = [{ id: "u15", name: "Under 15" }];

test("training filters combine schedule, team and search without widening scope", () => {
  const rows = [past, cancelled, whole, session];
  assert.equal(trainingSessionStatus(cancelled, now), "cancelled");
  assert.equal(trainingSessionStatus({ ...session, starts_at: "invalid" }, now), "unknown");
  assert.deepEqual(
    filterTrainingSessions(rows, teams, "footwork under 15", "u15", "upcoming", now),
    [session],
  );
  assert.deepEqual(filterTrainingSessions(rows, teams, "", "whole-club", "all", now), [whole]);
  assert.deepEqual(filterTrainingSessions(rows, teams, "", "missing", "all", now), []);
});

test("missing or external squads never widen attendance to all players", () => {
  const players = [{ id: "a" }, { id: "b" }];
  const squads = [
    { id: "local", playerIds: ["a"] },
    { id: "external", playerIds: ["b"], external: true },
  ];
  assert.deepEqual(trainingSquad(players, squads, "local"), [players[0]]);
  assert.equal(trainingSquad(players, squads, "external"), null);
  assert.equal(trainingSquad(players, squads, "missing"), null);
  assert.deepEqual(trainingSquad(players, squads, null), players);
});

test("attendance rates use only recorded eligible sessions and recognized marks", () => {
  const marks = [
    { session_id: "past", status: "present" },
    { session_id: "cancelled", status: "absent" },
    { session_id: "upcoming", status: "absent" },
    { session_id: "unloaded", status: "absent" },
    { session_id: "past", status: "unknown" },
  ];
  assert.deepEqual(recordedAttendance(marks, [past, cancelled, session], now), ["present"]);
});

test("schedule counts update with time and keep unknown dates separate", () => {
  const invalid = { ...session, id: "invalid", starts_at: "invalid" };
  const rows = [past, session, cancelled, invalid];
  assert.deepEqual(trainingScheduleCounts(rows, now), {
    upcoming: 1,
    past: 1,
    cancelled: 1,
    unknown: 1,
  });
  assert.deepEqual(trainingScheduleCounts(rows, now + 2 * 86_400_000), {
    upcoming: 0,
    past: 2,
    cancelled: 1,
    unknown: 1,
  });
  assert.deepEqual(trainingScheduleCounts(rows, null), {
    upcoming: 0,
    past: 0,
    cancelled: 1,
    unknown: 3,
  });
});
