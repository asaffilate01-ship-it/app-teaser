import assert from "node:assert/strict";
import test from "node:test";
import { buildRoundRobin } from "../src/lib/fixture-builder.ts";
import { demoCompetitionId, demoFixtureBuilderData } from "../src/lib/demo-fixtures.ts";
import {
  applyDemoCommand,
  applyDemoFixtureBatch,
  createDemoState,
  restoreDemo,
} from "../src/lib/demo-training.ts";

const options = {
  teamIds: ["team-1", "team-2", "team-3"],
  doubleRoundRobin: false,
  firstDate: "2027-03-06",
  startTime: "13:00",
  daysBetweenRounds: 7,
  groundIds: ["ground-1", "ground-2"],
};

test("actual round-robin planning creates playable dated fixtures in the practice workspace", () => {
  const initial = createDemoState();
  const planned = buildRoundRobin(options).fixtures;
  const next = applyDemoFixtureBatch(
    initial,
    "demo-1",
    "league_admin",
    demoCompetitionId("demo-1"),
    planned,
  );
  assert.ok(next);
  assert.equal(next.workspaces[0]!.fixtures.length, 5);
  assert.equal(next.workspaces[1]!.fixtures.length, 2);
  const records = demoFixtureBuilderData(next.workspaces[0]!);
  assert.equal(records.fixtures[2]?.startsAt, planned[0]?.startsAt);
  assert.equal(records.fixtures[2]?.groundId, planned[0]?.groundId);
  const fixture = next.workspaces[0]!.fixtures[2]!;
  const scored = applyDemoCommand(next, {
    workspaceId: "demo-1",
    role: "scorer",
    action: "start",
    target: fixture.id,
    value: "",
    other: "",
  });
  assert.equal(scored.workspaces[0]!.matches[fixture.id]?.settings.startTime, fixture.startsAt);
  assert.ok(scored.workspaces[0]!.matches[fixture.id]);
  assert.deepEqual(
    restoreDemo(JSON.stringify(scored.journal))?.workspaces[0]?.fixtures,
    scored.workspaces[0]?.fixtures,
  );
});

test("practice fixture batches reject unauthorised, foreign, invalid and conflicting input", () => {
  const initial = createDemoState();
  const planned = buildRoundRobin(options).fixtures;
  const save = (
    fixtures: typeof planned,
    role: "owner" | "viewer" = "owner",
    competitionId = demoCompetitionId("demo-1"),
  ) => applyDemoFixtureBatch(initial, "demo-1", role, competitionId, fixtures);
  assert.equal(save(planned, "viewer"), null);
  assert.equal(save(planned, "owner", demoCompetitionId("demo-2")), null);
  assert.equal(save([planned[0]!, { ...planned[1]!, groundId: "foreign" }]), null);
  assert.equal(save([planned[0]!, planned[0]!]), null);
  assert.equal(initial.workspaces[0]!.fixtures.length, 2);
  const next = save(planned);
  assert.ok(next);
  assert.equal(
    applyDemoFixtureBatch(next, "demo-1", "owner", demoCompetitionId("demo-1"), planned),
    null,
  );
});

test("a new fictional ground appears in the builder and is retained on replay", () => {
  const initial = createDemoState();
  const next = applyDemoCommand(initial, {
    workspaceId: "demo-1",
    role: "club_admin",
    action: "ground",
    target: "",
    value: "Practice North Ground",
    other: "",
  });
  assert.equal(demoFixtureBuilderData(next.workspaces[0]!).grounds.length, 3);
  assert.equal(demoFixtureBuilderData(next.workspaces[1]!).grounds.length, 2);
  assert.deepEqual(
    restoreDemo(JSON.stringify(next.journal))?.workspaces[0]?.grounds,
    next.workspaces[0]?.grounds,
  );
});
