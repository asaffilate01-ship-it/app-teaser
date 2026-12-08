import assert from "node:assert/strict";
import test from "node:test";
import { currentInnings, matchResult } from "../src/lib/cricket.ts";
import { demoAssessments } from "../src/lib/demo-assessments.ts";
import { practiceCupFinalists, practiceCupWinner } from "../src/lib/demo-cup.ts";
import { demoFixtureCapacity, demoFixtureRecords } from "../src/lib/demo-fixtures.ts";
import {
  applyDemoCommand,
  createDemoState,
  demoLeagueTable,
  restoreDemo,
  type DemoCommand,
  type DemoState,
} from "../src/lib/demo-training.ts";

function command(state: DemoState, input: Partial<DemoCommand>) {
  return applyDemoCommand(state, {
    workspaceId: "demo-1",
    role: "league_admin",
    action: "cup:create",
    target: "",
    value: '["team-1","team-2","team-3"]',
    other: "",
    ...input,
  });
}

function score(state: DemoState, target: string, action: string, value = "") {
  return command(state, { role: "scorer", target, action, value });
}

function finish(state: DemoState, fixture: string) {
  state = score(state, fixture, "start");
  for (let i = 0; i < 12; i++) state = score(state, fixture, "ball", "0");
  state = score(state, fixture, "next");
  state = score(state, fixture, "ball", "1");
  return score(state, fixture, "next");
}

const approve = (state: DemoState, target: string) =>
  command(state, { action: "result:review", target, value: "" });

test("three seeded teams receive a bye and cannot advance before result review", () => {
  let state = createDemoState();
  assert.equal(command(state, { role: "scorer" }), state);
  assert.equal(command(state, { value: '["team-1","team-1","team-2"]' }), state);
  assert.equal(command(state, { value: '["team-1","team-2","unknown"]' }), state);
  state = command(state, {});
  const get = () => state.workspaces[0]!;
  const cup = get().cup!;
  assert.equal(cup.semifinals[0]?.home, "team-1");
  assert.equal(cup.semifinals[0]?.fixtureId, null);
  assert.equal(get().fixtures.length, 3);
  assert.equal(demoFixtureCapacity(get()), 46);
  assert.equal(state.workspaces[1]?.cup, null);
  assert.equal(command(state, {}), state);
  const semi = cup.semifinals[1]!.fixtureId!;
  const final = { action: "cup:final", target: cup.id, value: "" };
  assert.equal(command(state, final), state);
  state = finish(state, semi);
  assert.equal(practiceCupFinalists(get()), null);
  assert.equal(
    command(state, { action: "result:review", target: semi, role: "club_admin" }),
    state,
  );
  state = approve(state, semi);
  assert.deepEqual(practiceCupFinalists(get()), ["team-1", "team-3"]);
  assert.equal(demoLeagueTable(get()).counted, 0);
  assert.equal(command(state, { ...final, role: "scorer" }), state);
  state = command(state, final);
  assert.equal(command(state, final), state);
  assert.equal(command(state, { action: "result:reopen", target: semi }), state);
  const finalId = get().cup!.finalId!;
  assert.equal(demoFixtureRecords(get()).find((row) => row.id === finalId)?.competitionId, cup.id);
  state = finish(state, finalId);
  assert.equal(practiceCupWinner(get(), finalId), null);
  state = approve(state, finalId);
  assert.equal(practiceCupWinner(get(), finalId), "team-3");
  assert.equal(demoLeagueTable(get()).counted, 0);
  const assessment = () =>
    demoAssessments(get(), "league_admin", state.journal, "2026-12-08").find(
      (row) => row.id === "knockout-cup",
    )?.complete;
  assert.equal(assessment(), true);
  const restored = restoreDemo(JSON.stringify(state.journal));
  assert.ok(restored);
  assert.deepEqual(restored!.workspaces[0]?.cup, get().cup);
  assert.equal(practiceCupWinner(restored!.workspaces[0]!, finalId), "team-3");
  state = command(state, { action: "result:reopen-reason", target: finalId, value: "Check score" });
  assert.equal(practiceCupWinner(get(), finalId), null);
  assert.equal(assessment(), false);
});

test("tied cup regulation innings require the actual Super Over before review", () => {
  let state = command(createDemoState(), {});
  const get = () => state.workspaces[0]!;
  const fixture = get().cup!.semifinals[1]!.fixtureId!;
  state = score(state, fixture, "start");
  for (let innings = 0; innings < 2; innings++) {
    for (let i = 0; i < 12; i++) state = score(state, fixture, "ball", "0");
    assert.equal(approve(state, fixture), state);
    state = score(state, fixture, "next");
  }
  assert.equal(currentInnings(get().matches[fixture]!).kind, "super-over");
  for (let i = 0; i < 6; i++) state = score(state, fixture, "ball", "0");
  state = score(state, fixture, "next");
  state = score(state, fixture, "ball", "1");
  state = score(state, fixture, "next");
  assert.equal(matchResult(get().matches[fixture]!)?.decidedBySuperOver, true);
  state = approve(state, fixture);
  assert.equal(practiceCupWinner(get(), fixture), "team-2");
  assert.ok(restoreDemo(JSON.stringify(state.journal)));
});
