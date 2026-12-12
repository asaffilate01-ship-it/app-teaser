import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCricLumeEventDraft,
  draftEventTitle,
  parseCricLumeEventDraft,
} from "../src/lib/criclume-event-draft.ts";

const event = {
  organisation_id: "club-a",
  kind: "tournament",
  starts_at: "2027-05-02T12:00:00+01:00",
  ends_at: "2027-05-02T17:00:00+01:00",
  cancelled_at: null,
  title: "Private source title",
  notes: "Private notes",
  player_id: "private player",
  location: "private venue",
};

test("reviewed file includes only generic event category and UTC instants", () => {
  const draft = buildCricLumeEventDraft(event, "club-a", true);
  assert.deepEqual(draft, {
    schema: "criclume.event-planning-draft.v1",
    target: "eventplanr-uk",
    eventKind: "tournament",
    startsAt: "2027-05-02T11:00:00.000Z",
    endsAt: "2027-05-02T16:00:00.000Z",
  });
  assert.equal(draftEventTitle("tournament"), "Cricket tournament");
  assert.doesNotMatch(JSON.stringify(draft), /private|club-a|player_id/i);
  assert.deepEqual(parseCricLumeEventDraft(JSON.stringify(draft)), draft);
});

test("rejects other clubs, unauthorised users, cancelled and unsupported events", () => {
  assert.equal(buildCricLumeEventDraft(event, "club-b", true), null);
  assert.equal(buildCricLumeEventDraft(event, "club-a", false), null);
  for (const change of [
    { cancelled_at: "2026-12-12T12:00:00.000Z" },
    { kind: "match" },
    { starts_at: "2027-05-02T12:00:00" },
    { ends_at: "2027-05-02T10:00:00.000Z" },
  ]) {
    assert.equal(buildCricLumeEventDraft({ ...event, ...change }, "club-a", true), null);
  }
});

test("import parser rejects added identity, malformed dates and wrong service or version", () => {
  const draft = buildCricLumeEventDraft(event, "club-a", true);
  for (const change of [
    { player: "someone" },
    { schema: "criclume.event-planning-draft.v2" },
    { target: "other" },
    { startsAt: "2027-02-30T11:00:00.000Z" },
    { endsAt: "2027-05-01T16:00:00.000Z" },
  ]) {
    assert.equal(parseCricLumeEventDraft(JSON.stringify({ ...draft, ...change })), null);
  }
  assert.equal(parseCricLumeEventDraft("x".repeat(1025)), null);
});
