import assert from "node:assert/strict";
import test from "node:test";
import {
  publicFixtureCalendarAvailable,
  publicFixtureCalendarIcs,
} from "../src/lib/public-fixture-calendar.ts";

const fixture = {
  slug: "winter-final",
  status: "scheduled",
  startsAt: "2026-12-20T10:30:00+05:00",
  homeTeam: "North",
  awayTeam: "South",
  ground: "Main ground",
};
const date = new Date("2026-12-09T00:00:00Z");

test("public calendar uses the published slug, recorded time and public team names only", () => {
  const calendar = publicFixtureCalendarIcs(fixture, date);
  assert.ok(calendar);
  assert.match(calendar, /DTSTART:20261220T053000Z/);
  assert.match(calendar, /UID:criclume-public-winter-final@criclume.com/);
  assert.match(calendar, /SUMMARY:North v South/);
  assert.match(calendar, /LOCATION:Main ground/);
  assert.doesNotMatch(calendar, /DTEND|ATTENDEE|ORGANIZER/);
});

test("unavailable, unscheduled or invalid fixtures are not offered as calendar events", () => {
  for (const input of [
    { ...fixture, status: "live" },
    { ...fixture, status: "cancelled" },
    { ...fixture, startsAt: null },
    { ...fixture, startsAt: "2026-02-30T10:00:00Z" },
    { ...fixture, startsAt: "2026-12-20T10:30" },
    { ...fixture, slug: "../private" },
  ]) {
    assert.equal(publicFixtureCalendarAvailable(input), false);
    assert.equal(publicFixtureCalendarIcs(input, date), null);
  }
});
