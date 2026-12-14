import assert from "node:assert/strict";
import test from "node:test";
import {
  clubUpcomingEvents,
  filterClubEvents,
  focusedClubEvents,
} from "../src/lib/club-calendar-navigation.ts";

const now = Date.parse("2026-12-09T12:00:00Z");
const event = {
  id: "event",
  organisation_id: "club-a",
  title: "Winter nets",
  starts_at: "2026-12-09T14:00:00Z",
  cancelled_at: null,
  kind: "training",
  team_id: "team-a",
  location: "Main ground",
};
const whole = { ...event, id: "whole", kind: "meeting", title: "Committee", team_id: null };
const earlier = { ...event, id: "earlier", starts_at: "2026-12-09T10:00:00Z" };

test("calendar excludes other clubs, cancelled and invalid events, retaining recent match-day events", () => {
  const rows = [
    event,
    { ...event, id: "other", organisation_id: "club-b" },
    { ...event, id: "cancelled", cancelled_at: "2026-12-09T08:00:00Z" },
    { ...event, id: "bad", starts_at: "invalid" },
    { ...event, id: "past", starts_at: "2026-12-09T05:59:59Z" },
    earlier,
  ];
  assert.deepEqual(clubUpcomingEvents(rows, "club-a", now), [earlier, event]);
  assert.deepEqual(clubUpcomingEvents(rows, "club-a", NaN), []);
});

test("calendar search uses visible labels and combines event kind and team filters", () => {
  const teams = () => "First XI";
  const rows = [event, whole];
  assert.deepEqual(
    filterClubEvents(rows, { query: "winter first", kind: "training", teamId: "team-a" }, teams),
    [event],
  );
  assert.deepEqual(filterClubEvents(rows, { query: "", kind: "", teamId: "whole" }, teams), [
    whole,
  ]);
  assert.deepEqual(filterClubEvents(rows, { query: "team-a", kind: "", teamId: "" }, teams), []);
});

test("an exact selected event never widens to missing, foreign or duplicate records", () => {
  const scoped = clubUpcomingEvents(
    [event, whole, { ...event, id: "foreign", organisation_id: "club-b" }],
    "club-a",
    now,
  );
  assert.deepEqual(focusedClubEvents(scoped, event.id), [event]);
  assert.deepEqual(focusedClubEvents(scoped, "foreign"), []);
  assert.deepEqual(focusedClubEvents(scoped, "missing"), []);
  assert.deepEqual(focusedClubEvents([event, event, whole], event.id), []);
  assert.deepEqual(focusedClubEvents(scoped, ""), scoped);
});
