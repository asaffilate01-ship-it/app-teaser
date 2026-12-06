import assert from "node:assert/strict";
import test from "node:test";
import { demoAssessments } from "../src/lib/demo-assessments.ts";
import { applyDemoCommand, createDemoState, restoreDemo } from "../src/lib/demo-training.ts";

test("organisation creation evidence is scoped to the originating role and organisation", () => {
  const initial = createDemoState();
  const command = {
    workspaceId: "demo-1",
    role: "owner" as const,
    action: "workspace",
    target: "",
    value: "Another fictional cricket club",
    other: "club",
  };
  assert.equal(applyDemoCommand(initial, { ...command, role: "viewer" }), initial);
  const state = applyDemoCommand(initial, command);
  assert.equal(state.workspaces.length, initial.workspaces.length + 1);
  const evidence = (workspaceIndex: number, role: "owner" | "league_admin") =>
    demoAssessments(state.workspaces[workspaceIndex]!, role, state.journal, "2026-12-06").find(
      (row) => row.id === "new-organisation",
    )?.complete;
  assert.equal(evidence(0, "owner"), true);
  assert.equal(evidence(0, "league_admin"), false);
  assert.equal(evidence(1, "owner"), false);
  assert.equal(applyDemoCommand(state, command), state);
  assert.deepEqual(restoreDemo(JSON.stringify(state.journal)), state);
});
