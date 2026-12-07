import assert from "node:assert/strict";
import test from "node:test";
import {
  currentPracticeRules,
  initialPracticeRules,
  parsePracticePoints,
} from "../src/lib/demo-competition-rules.ts";
import { demoFixtureBuilderData } from "../src/lib/demo-fixtures.ts";
import { demoAssessments } from "../src/lib/demo-assessments.ts";
import {
  applyDemoCommand,
  createDemoState,
  demoLeagueTable,
  restoreDemo,
  type DemoCommand,
  type DemoState,
} from "../src/lib/demo-training.ts";

const target = "demo-1-competition";
function command(state: DemoState, partial: Partial<DemoCommand>) {
  return applyDemoCommand(state, {
    workspaceId: "demo-1",
    role: "league_admin",
    action: "competition:rules",
    target,
    value: JSON.stringify([1, 4, 2, 1, 0]),
    other: "Fictional revised points policy",
    ...partial,
  });
}

test("practice points rules require a bounded and current version", () => {
  assert.deepEqual(parsePracticePoints("[1,4,2,1,0]", 1), {
    win: 4,
    tie: 2,
    noResult: 1,
    loss: 0,
  });
  for (const raw of [
    "invalid",
    "null",
    "[1,2,2,1,0]",
    "[1,4,0,1,1]",
    "[1,21,2,1,0]",
    "[1,4,2,1,-1]",
    '[1,"4",2,1,0]',
    "[1,4,1.5,1,0]",
    "[1,4,2,1,null]",
    "[2,4,2,1,0]",
  ]) {
    assert.equal(parsePracticePoints(raw, 1), null);
  }
});

test("versioned rules are shared with scheduling and locked after scoring begins", () => {
  let state = createDemoState();
  assert.deepEqual(state.workspaces[0]?.ruleHistory, initialPracticeRules());
  assert.equal(command(state, { role: "scorer" }), state);
  assert.equal(command(state, { workspaceId: "demo-2" }), state);
  assert.equal(command(state, { other: " " }), state);
  assert.equal(command(state, { value: "[1,2,1,1,0]" }), state);
  state = command(state, {});
  const workspace = state.workspaces[0]!;
  const policy = currentPracticeRules(workspace.ruleHistory);
  assert.equal(policy.version, 2);
  assert.equal(policy.points.win, 4);
  assert.equal(state.workspaces[1]?.ruleHistory.length, 1);
  assert.deepEqual(demoFixtureBuilderData(workspace).competitions[0]?.rules, policy);
  assert.equal(demoFixtureBuilderData(workspace).competitions[0]?.activeRuleVersion, 2);
  const evidence = demoAssessments(workspace, "league_admin", state.journal, "2026-12-07");
  assert.equal(evidence.find((row) => row.id === "competition-policy")?.complete, true);
  assert.equal(command(state, { value: "[1,6,2,1,0]" }), state);
  state = command(state, { value: "[2,6,2,1,0]" });
  const score = (action: string, value = "") => {
    state = command(state, { role: "scorer", action, target: "fixture-1", value, other: "" });
  };
  score("start");
  assert.equal(command(state, { value: "[3,8,2,1,0]" }), state);
  for (let i = 0; i < 12; i++) score("ball", "0");
  score("next");
  score("ball", "1");
  score("next");
  state = command(state, { action: "result:review", target: "fixture-1" });
  const table = demoLeagueTable(state.workspaces[0]!);
  assert.equal(table.rows.find((row) => row.teamId === "team-2")?.points, 6);
  const restored = restoreDemo(JSON.stringify(state.journal));
  assert.ok(restored);
  assert.deepEqual(restored!.workspaces[0]?.ruleHistory, state.workspaces[0]?.ruleHistory);
  assert.deepEqual(
    demoLeagueTable(restored!.workspaces[0]!),
    demoLeagueTable(state.workspaces[0]!),
  );
});

test("a pre-match points deduction freezes the rules even after reversal", () => {
  let state = createDemoState();
  state = command(state, {
    action: "competition:deduct",
    target: "team-1",
    value: "2",
    other: "Fictional non-match penalty",
  });
  assert.equal(state.workspaces[0]?.pointAdjustments.length, 1);
  assert.equal(command(state, {}), state);
  const original = state.workspaces[0]!.pointAdjustments[0]!;
  state = command(state, {
    action: "competition:reverse",
    target: original.id,
    value: "",
    other: "Fictional reversal",
  });
  assert.equal(state.workspaces[0]?.pointAdjustments.length, 2);
  assert.equal(command(state, {}), state);
});
