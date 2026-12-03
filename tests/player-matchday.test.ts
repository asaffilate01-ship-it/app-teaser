import { test } from "node:test";
import assert from "node:assert/strict";
import { personalMatchdayEvents, personalPublishedPick } from "../src/lib/player-matchday.ts";

const future = "2027-01-10T10:00:00Z";
const event = {
  id: "match",
  organisation_id: "club",
  team_id: "first",
  starts_at: future,
  cancelled_at: null,
  selection_published_at: null,
};
const teams = [
  { id: "first", playerIds: ["mine", "other"] },
  { id: "second", playerIds: ["other"] },
  { id: "external", playerIds: ["mine"], external: true },
];
const base = {
  organisationId: "club",
  teams,
  clubPlayerIds: ["mine", "other"],
  linkedPlayerIds: ["mine", "outside"],
  now: Date.parse("2027-01-01T00:00:00Z"),
};

test("personal matchday schedule includes only linked and eligible players", () => {
  const result = personalMatchdayEvents({
    ...base,
    events: [
      event,
      { ...event, id: "whole", team_id: null },
      { ...event, id: "unknown", team_id: "unknown" },
      { ...event, id: "other-team", team_id: "second" },
      { ...event, id: "external", team_id: "external" },
      { ...event, id: "other-club", organisation_id: "different" },
      { ...event, id: "cancelled", cancelled_at: future },
      { ...event, id: "past", starts_at: "2026-12-01T10:00:00Z" },
      { ...event, id: "invalid", starts_at: "invalid" },
    ],
  });
  assert.deepEqual(
    result.map(({ event: item, playerIds }) => [item.id, playerIds]),
    [
      ["match", ["mine"]],
      ["whole", ["mine"]],
    ],
  );
  assert.deepEqual(personalMatchdayEvents({ ...base, events: [event], linkedPlayerIds: [] }), []);
});

test("personal selection does not expose drafts or picks from another club or event", () => {
  const pick = { organisation_id: "club", event_id: "match", player_id: "mine", slot: "playing" };
  assert.equal(personalPublishedPick(event, "mine", [pick]), undefined);
  const published = { ...event, selection_published_at: future };
  assert.equal(personalPublishedPick(published, "mine", [pick]), pick);
  assert.equal(personalPublishedPick(published, "other", [pick]), undefined);
  assert.equal(
    personalPublishedPick(published, "mine", [{ ...pick, organisation_id: "other" }]),
    undefined,
  );
  assert.equal(
    personalPublishedPick({ ...published, cancelled_at: future }, "mine", [pick]),
    undefined,
  );
});
