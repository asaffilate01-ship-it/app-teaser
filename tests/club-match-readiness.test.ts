import assert from "node:assert/strict";
import test from "node:test";
import { clubMatchReadiness } from "../src/lib/club-match-readiness.ts";
import type { ClubEvent, ClubOfficeData } from "../src/lib/club-office-cloud.ts";

const event = {
  id: "match",
  organisation_id: "club",
  kind: "match",
  starts_at: "2027-01-10T10:00:00Z",
  ends_at: "2027-01-10T15:00:00Z",
} as ClubEvent;

const base = {
  events: [event],
  availability: [
    { organisation_id: "club", event_id: "match", player_id: "a", status: "available" },
    { organisation_id: "other", event_id: "match", player_id: "b", status: "available" },
    { organisation_id: "club", event_id: "match", player_id: "outside", status: "available" },
  ],
  selections: [
    { organisation_id: "club", event_id: "match", player_id: "a", slot: "playing" },
    { organisation_id: "club", event_id: "match", player_id: "b", slot: "playing" },
    { organisation_id: "club", event_id: "match", player_id: "a", slot: "playing" },
    { organisation_id: "club", event_id: "match", player_id: "outside", slot: "playing" },
  ],
  rides: [],
  rideBookings: [],
  loans: [],
} as Pick<
  ClubOfficeData,
  "events" | "availability" | "selections" | "rides" | "rideBookings" | "loans"
>;

test("readiness counts only eligible and scoped players without duplicating selections", () => {
  const result = clubMatchReadiness(event, ["a", "b"], base, "2027-01-09");
  assert.equal(result.playing, 2);
  assert.equal(result.availability.available, 1);
  assert.deepEqual(result.availability.noReply, ["b"]);
  assert.deepEqual(result.selectedWithoutYes, ["b"]);
});

test("readiness flags a selected player in another overlapping club match", () => {
  const other = {
    ...event,
    id: "other-match",
    starts_at: "2027-01-10T14:00:00Z",
    ends_at: "2027-01-10T17:00:00Z",
  };
  const picks = [...base.selections, { ...base.selections[0]!, event_id: other.id }];
  const data = { ...base, events: [event, other], selections: picks };
  assert.deepEqual(clubMatchReadiness(event, ["a", "b"], data, "2027-01-09").conflicting, ["a"]);
  const cancelled = { ...other, cancelled_at: event.starts_at };
  const result = clubMatchReadiness(
    event,
    ["a", "b"],
    { ...data, events: [event, cancelled] },
    "2027-01-09",
  );
  assert.deepEqual(result.conflicting, []);
});

test("confirmed outbound and return lift counts exclude cancelled rides and other clubs", () => {
  const rides = [
    { id: "out", organisation_id: "club", event_id: "match", direction: "to" },
    { id: "back", organisation_id: "club", event_id: "match", direction: "from" },
    {
      id: "cancelled",
      organisation_id: "club",
      event_id: "match",
      direction: "both",
      cancelled_at: event.starts_at,
    },
  ] as ClubOfficeData["rides"];
  const rideBookings = [
    { organisation_id: "club", ride_id: "out", player_id: "a", status: "confirmed" },
    { organisation_id: "club", ride_id: "out", player_id: "b", status: "requested" },
    { organisation_id: "club", ride_id: "back", player_id: "a", status: "confirmed" },
    { organisation_id: "other", ride_id: "back", player_id: "b", status: "confirmed" },
    { organisation_id: "club", ride_id: "cancelled", player_id: "b", status: "confirmed" },
  ] as ClubOfficeData["rideBookings"];
  const result = clubMatchReadiness(
    event,
    ["a", "b"],
    { ...base, rides, rideBookings },
    "2027-01-09",
  );
  assert.equal(result.outbound, 1);
  assert.equal(result.inbound, 1);
});

test("conflicting availability cannot count as confirmed readiness", () => {
  const response = base.availability[0]!;
  const result = clubMatchReadiness(
    event,
    ["a", "b"],
    { ...base, availability: [...base.availability, { ...response, status: "unavailable" }] },
    "2027-01-09",
  );
  assert.equal(result.availability.available, 0);
  assert.deepEqual(result.availability.noReply, ["a", "b"]);
  assert.deepEqual(result.selectedWithoutYes, ["a", "b"]);
});

test("readiness distinguishes known clashes from missing fixture timing", () => {
  const other = { ...event, id: "later", starts_at: "2027-01-10T16:00:00Z", ends_at: null };
  const current = { ...event, ends_at: null };
  const picks = [...base.selections, { ...base.selections[0]!, event_id: other.id }];
  const result = clubMatchReadiness(
    current,
    ["a", "b"],
    { ...base, events: [current, other], selections: picks },
    "2027-01-09",
  );
  assert.deepEqual(result.conflicting, []);
  assert.deepEqual(result.timingUnverified, ["a"]);
});

test("readiness separates publication states without claiming attendance confirmation", () => {
  const published = {
    ...event,
    id: "published",
    selection_published_at: "2027-01-09T12:00:00Z",
  };
  const draft = { ...event, id: "draft", selection_published_at: null };
  const unknown = { ...event, id: "unknown", selection_published_at: "invalid" };
  const selections = [
    ...base.selections,
    { ...base.selections[0]!, event_id: published.id },
    { ...base.selections[1]!, event_id: draft.id },
    { ...base.selections[1]!, event_id: unknown.id },
  ];
  const result = clubMatchReadiness(
    event,
    ["a", "b"],
    { ...base, events: [event, published, draft, unknown], selections },
    "2027-01-09",
  );
  assert.deepEqual(result.conflicting, ["a", "b"]);
  assert.deepEqual(result.publishedClashes, ["a"]);
  assert.deepEqual(result.draftClashes, ["b"]);
  assert.deepEqual(result.unverifiedPublicationClashes, ["b"]);
});
