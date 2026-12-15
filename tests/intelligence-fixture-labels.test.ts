import assert from "node:assert/strict";
import test from "node:test";
import { intelligenceFixtureLabels } from "../src/lib/intelligence-fixture-labels.ts";

const fixture = {
  id: "fixture-a",
  homeTeamId: "home",
  awayTeamId: "away",
  status: "innings_break",
  scheduledAt: "2026-12-15T16:00:00+05:00",
  startedAt: null,
};
const teams = [
  { id: "home", name: "CricLume XI" },
  { id: "away", name: "Visitors" },
];

test("fixture labels show club team names and explicit UTC time", () => {
  assert.equal(
    intelligenceFixtureLabels([fixture], teams).get(fixture.id),
    "CricLume XI v Visitors · 2026-12-15 11:00 UTC · innings break",
  );
});

test("missing club records and invalid dates never invent names or a date", () => {
  assert.equal(
    intelligenceFixtureLabels([{ ...fixture, scheduledAt: "bad" }], []).get(fixture.id),
    "Home team v Away team · Date not recorded · innings break · Ref fixture-",
  );
});

test("otherwise identical labels remain distinguishable by their reference", () => {
  const first = { ...fixture, id: "11111111-fixture" };
  const second = { ...fixture, id: "22222222-fixture" };
  const labels = intelligenceFixtureLabels([first, second], teams);
  assert.match(labels.get(first.id) ?? "", /Ref 11111111$/);
  assert.match(labels.get(second.id) ?? "", /Ref 22222222$/);
});

test("timezone-free timestamps are not presented as verified UTC dates", () => {
  const row = { ...fixture, scheduledAt: "2026-12-15T11:00:00" };
  assert.match(intelligenceFixtureLabels([row], teams).get(row.id) ?? "", /Date not recorded/);
});
