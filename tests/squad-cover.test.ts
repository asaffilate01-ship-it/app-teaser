import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSquadCover,
  fixtureTimingRelation,
  selectionCommitmentLabel,
  selectionCommitments,
} from "../src/lib/squad-cover.ts";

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
  selection_published_at: "2027-01-09T12:00:00Z",
  title: "Other XI match",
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
  assert.equal(fixtureTimingRelation(event, { ...other, starts_at: event.ends_at }), "separate");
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

test("draft and unverified overlap remain review tasks, not cleared or accepted selections", () => {
  const draft = { ...other, id: "draft", selection_published_at: null };
  const unknown = { ...other, id: "unknown", selection_published_at: "invalid" };
  const result = buildSquadCover({
    event,
    events: [event, other, draft, unknown],
    picks: [
      pick("published", "playing", other.id),
      pick("draft-player", "playing", draft.id),
      pick("unknown-player", "reserve", unknown.id),
      pick("starter"),
      pick("starter", "playing", draft.id),
    ],
    replies: ["published", "draft-player", "unknown-player", "starter"].map((id) => reply(id)),
    squad: ["published", "draft-player", "unknown-player", "starter"],
    sideSize: 11,
  });
  assert.equal(result.candidates.find((row) => row.playerId === "published")?.state, "unavailable");
  assert.equal(result.candidates.find((row) => row.playerId === "draft-player")?.state, "review");
  assert.equal(result.candidates.find((row) => row.playerId === "unknown-player")?.state, "review");
  assert.deepEqual(result.playingForReview, ["starter"]);
  assert.equal(result.playingCommitments[0]?.details[0]?.publication, "draft");
  assert.equal(
    selectionCommitmentLabel(result.playingCommitments[0]!.details[0]!),
    "Draft selection · fixture overlap",
  );
});

test("duplicate fixture identities fail closed and cannot select a preferred publication", () => {
  const result = selectionCommitments(
    event,
    [other, { ...other, selection_published_at: null }],
    [pick("a", "playing", other.id), pick("a", "reserve", other.id)],
  );
  const detail = result.get("a");
  assert.deepEqual(detail?.clashes, []);
  assert.deepEqual(detail?.uncertain, [other.id]);
  assert.equal(detail?.details.length, 1);
  assert.equal(detail?.details[0]?.publication, "unknown");
});
