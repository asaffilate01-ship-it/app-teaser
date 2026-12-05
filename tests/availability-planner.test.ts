import assert from "node:assert/strict";
import test from "node:test";
import {
  matchesAvailabilityFilter,
  planClubAvailability,
} from "../src/lib/availability-planner.ts";

const now = Date.parse("2026-12-04T00:00:00Z");
const event = {
  id: "match",
  organisation_id: "club",
  team_id: "first",
  title: "First XI",
  starts_at: "2026-12-06T12:00:00Z",
  cancelled_at: null,
  kind: "match",
};
const base = {
  organisationId: "club",
  teams: [{ id: "first", playerIds: ["a", "b"] }],
  playerIds: ["a", "b", "c"],
  replies: [],
  now,
  days: 7 as const,
};

test("planning excludes cancelled, past, unrelated and out-of-range events", () => {
  const rows = planClubAvailability({
    ...base,
    events: [
      event,
      { ...event, id: "cancelled", cancelled_at: event.starts_at },
      { ...event, id: "other", organisation_id: "another" },
      { ...event, id: "past", starts_at: "2026-12-01T12:00:00Z" },
      { ...event, id: "later", starts_at: "2027-01-01T12:00:00Z" },
      { ...event, id: "social", kind: "social" },
    ],
  });
  assert.deepEqual(
    rows.map((row) => row.event.id),
    ["match"],
  );
});

test("planning does not widen an absent or external team to the whole club", () => {
  const rows = planClubAvailability({
    ...base,
    events: [
      { ...event, team_id: "missing" },
      { ...event, id: "whole", team_id: null },
    ],
  });
  assert.deepEqual(rows[0]?.squad, []);
  assert.deepEqual(rows[1]?.squad, ["a", "b", "c"]);
});

test("replies are scoped to eligible players and conflicting replies remain unresolved", () => {
  const reply = {
    organisation_id: "club",
    event_id: "match",
    player_id: "a",
    status: "available",
  };
  const [row] = planClubAvailability({
    ...base,
    events: [event],
    replies: [
      reply,
      { ...reply, status: "unavailable" },
      { ...reply, player_id: "b", organisation_id: "other" },
      { ...reply, player_id: "c" },
    ],
  });
  assert.equal(row?.summary.available, 0);
  assert.deepEqual(row?.summary.noReply, ["a", "b"]);
});

test("availability totals use valid scoped responses and distinct squad members", () => {
  const [row] = planClubAvailability({
    ...base,
    teams: [{ id: "first", playerIds: ["a", "a", "b"] }],
    events: [event],
    replies: [
      { organisation_id: "club", event_id: "match", player_id: "a", status: "available" },
      { organisation_id: "club", event_id: "match", player_id: "b", status: "waitlist" },
    ],
  });
  assert.equal(row?.summary.available, 1);
  assert.equal(row?.summary.waitlist, 1);
  assert.deepEqual(row?.summary.noReply, []);
});

test("fixture response filters do not mistake an empty squad for a fully reviewed fixture", () => {
  const empty = { squad: [], summary: { noReply: [] } };
  const incomplete = { squad: ["a", "b"], summary: { noReply: ["b"] } };
  const reviewed = { squad: ["a"], summary: { noReply: [] } };
  assert.equal(matchesAvailabilityFilter(empty, "reviewed"), false);
  assert.equal(matchesAvailabilityFilter(empty, "no-squad"), true);
  assert.equal(matchesAvailabilityFilter(incomplete, "unanswered"), true);
  assert.equal(matchesAvailabilityFilter(reviewed, "reviewed"), true);
  assert.equal(matchesAvailabilityFilter(reviewed, "unanswered"), false);
});
