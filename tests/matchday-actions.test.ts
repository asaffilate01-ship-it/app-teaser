import assert from "node:assert/strict";
import test from "node:test";
import { buildMatchdayActions } from "../src/lib/matchday-actions.ts";

type Input = Parameters<typeof buildMatchdayActions>[0];
type Data = Input["data"];
const now = Date.parse("2026-12-04T12:00:00Z");
const event = {
  id: "event",
  organisation_id: "club",
  team_id: "team",
  title: "Saturday match",
  kind: "match",
  starts_at: "2026-12-05T12:00:00Z",
  reply_by: "2026-12-04T20:00:00Z",
  availability_open: true,
  selection_published_at: null,
  cancelled_at: null,
} as Data["events"][number];

function plan(overrides: Partial<Data> = {}) {
  return buildMatchdayActions({
    organisationId: "club",
    playerIds: ["player", "other"],
    teams: [{ id: "team", playerIds: ["player", "other"] }],
    now,
    today: "2026-12-04",
    data: {
      myPlayerIds: ["player", "unrelated"],
      events: [event],
      availability: [],
      selections: [],
      rides: [],
      rideBookings: [],
      loans: [],
      ...overrides,
    },
  });
}

test("action briefing identifies only linked eligible players with outstanding replies", () => {
  const rows = plan();
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.playerId, "player");
  assert.equal(rows[0]?.kind, "reply");
  assert.equal(rows[0]?.eventId, event.id);
  assert.equal(rows[0]?.urgent, true);
  assert.deepEqual(plan({ myPlayerIds: ["unrelated"] }), []);
});

test("closed, cancelled and distant events do not produce response actions", () => {
  assert.deepEqual(plan({ events: [{ ...event, availability_open: false }] }), []);
  assert.deepEqual(plan({ events: [{ ...event, cancelled_at: event.starts_at }] }), []);
  assert.deepEqual(plan({ events: [{ ...event, starts_at: "2027-01-01T12:00:00Z" }] }), []);
});

test("draft selections stay private and a published selection is not treated as acceptance", () => {
  const selection = {
    organisation_id: "club",
    event_id: "event",
    player_id: "player",
    slot: "playing",
  } as Data["selections"][number];
  const closed = { ...event, availability_open: false };
  assert.deepEqual(plan({ events: [closed], selections: [selection] }), []);
  const rows = plan({
    events: [{ ...closed, selection_published_at: event.reply_by }],
    selections: [selection],
  });
  assert.equal(rows[0]?.kind, "selection-review");
  assert.equal(rows[0]?.eventId, event.id);
});

test("pending lifts and overdue equipment are scoped and returned equipment is excluded", () => {
  const ride = {
    id: "ride",
    organisation_id: "club",
    event_id: "event",
    direction: "to",
    cancelled_at: null,
  } as Data["rides"][number];
  const booking = {
    organisation_id: "club",
    ride_id: "ride",
    player_id: "player",
    status: "requested",
  } as Data["rideBookings"][number];
  const loan = {
    id: "loan",
    organisation_id: "club",
    player_id: "player",
    due_back_on: "2026-12-01",
    returned_at: null,
  } as Data["loans"][number];
  const rows = plan({
    rides: [ride],
    rideBookings: [booking, { ...booking, player_id: "other" }],
    loans: [loan, { ...loan, id: "returned", returned_at: event.starts_at }],
  });
  assert.deepEqual(
    rows.map((row) => row.kind),
    ["overdue-kit", "reply", "lift-request"],
  );
  assert.equal(rows.find((row) => row.kind === "lift-request")?.eventId, event.id);
});

test("duplicate availability rows require reconciliation instead of inviting a blocked write", () => {
  const answer = {
    organisation_id: "club",
    event_id: "event",
    player_id: "player",
    status: "available",
  } as Data["availability"][number];
  assert.deepEqual(plan({ availability: [answer] }), []);
  const rows = plan({ availability: [answer, answer] });
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.eventId, event.id);
  assert.match(rows[0]?.detail ?? "", /Multiple availability records need review/);
  assert.equal(
    plan({ availability: [answer, { ...answer, organisation_id: "other" }] }).length,
    0,
  );
});
