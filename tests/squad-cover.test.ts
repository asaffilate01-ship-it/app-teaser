import assert from "node:assert/strict";
import test from "node:test";
import { buildSquadCover, fixtureTimingRelation, selectionCommitments } from "../src/lib/squad-cover.ts";

const event = {
  id: "fixture",
  organisation_id: "club",
  kind: "match",
  starts_at: "2027-01-10T10:00:00Z",
  ends_at: "2027-01-10T15:00:00Z",
  cancelled_at: null,
};
const other = {
  ...event,
  id: "other",
  starts_at: "2027-01-10T14:00:00Z",
  ends_at: null,
};
const reply = (id: string, status = "available") => ({
  organisation_id: "club",
  event_id: event.id,
  player_id: id,
  status,
});
const pick = (id: string, slot = "playing", eventId = event.id) => ({
  organisation_id: "club",
  event_id: eventId,
  player_id: id,
  slot,
});

test("an earlier known finish resolves timing without inventing a later duration", () => {
  assert.equal(fixtureTimingRelation(event, other), "overlap");
  assert.equal(
    fixtureTimingRelation(event, { ...other, starts_at: event.ends_at }),
    "separate",
  );
  assert.equal(fixtureTimingRelation({ ...event, ends_at: null }, other), "unknown");
  assert.equal(fixtureTimingRelation({ ...event, ends_at: null }, event), "overlap");
});

test("cover desk prioritizes available reserves and excludes selected and outside players", () => {
  const result = buildSquadCover({
    event,
    events: [event, other],
    picks: [pick("starter"), pick("reserve", "reserve"), pick("clash", "playing", other.id)],
    replies: ["starter", "reserve", "free", "clash", "outside"].map((id) => reply(id)),
    squad: ["starter", "reserve", "free", "clash", "unknown", "free"],
    sideSize: 11,
  });
  assert.equal(result.openPlaces, 10);
  assert.deepEqual(
    result.candidates.map((row) => [row.playerId, row.state]),
    [
      ["reserve", "available"],
      ["free", "available"],
      ["unknown", "review"],
      ["clash", "unavailable"],
    ],
  );
});

test("duplicate replies, conflicting picks and unknown fixture times require review", () => {
  const result = buildSquadCover({
    event: { ...event, ends_at: null },
    events: [event, other],
    picks: [
      pick("duplicate", "reserve"),
      pick("duplicate", "twelfth"),
      pick("unknown-time", "reserve", other.id),
      pick("starter"),
    ],
    replies: [
      reply("duplicate"),
      reply("conflict"),
      reply("conflict", "maybe"),
      reply("duplicate-reply"),
      reply("duplicate-reply"),
      reply("unknown-time"),
    ],
    squad: ["duplicate", "conflict", "duplicate-reply", "unknown-time", "starter"],
    sideSize: 11,
  });
  assert.ok(result.candidates.every((row) => row.state === "review"));
  assert.deepEqual(result.playingForReview, ["starter"]);
});

test("cancelled and out-of-club commitments cannot create confirmed clashes", () => {
  const result = selectionCommitments(
    event,
    [{ ...other, cancelled_at: event.starts_at }],
    [pick("a", "playing", other.id), { ...pick("b", "playing", other.id), organisation_id: "x" }],
  );
  assert.equal(result.size, 0);
});
