import assert from "node:assert/strict";
import test from "node:test";
import { currentInnings, summarizeInnings } from "../src/lib/cricket.ts";
import { platformRoles } from "../src/lib/platform.ts";
import {
  applyDemoCommand,
  createDemoState,
  demoStepAllowed,
  demoSteps,
  restoreDemo,
  validDemoCode,
  type DemoCommand,
  type DemoState,
} from "../src/lib/demo-training.ts";

function command(state: DemoState, input: Partial<DemoCommand>) {
  return applyDemoCommand(state, {
    workspaceId: "demo-1",
    role: "owner",
    action: "",
    target: "",
    value: "",
    other: "",
    ...input,
  });
}

test("the public code opens a bounded synthetic workspace, never a production login", () => {
  assert.equal(validDemoCode(" criclume "), true);
  assert.equal(validDemoCode("wrong"), false);
  const state = createDemoState();
  assert.equal(state.workspaces.length, 5);
  assert.ok(state.workspaces.every((item) => item.suppliers.length === 12));
  assert.ok(state.workspaces.every((item) => item.teams.length === 3));
  assert.ok(
    platformRoles.every(
      (role) =>
        ["scorer", "player", "viewer"].includes(role) ||
        demoSteps.some((step) => demoStepAllowed(role, step)),
    ),
  );
});

test("role-gated creation and new organisations preserve separate scenario state", () => {
  const initial = createDemoState();
  assert.equal(command(initial, { role: "viewer", action: "team", value: "New XI" }), initial);
  let state = command(initial, { role: "club_admin", action: "team", value: "New XI" });
  assert.equal(state.workspaces[0]?.teams.length, 4);
  assert.equal(state.workspaces[1]?.teams.length, 3);
  state = command(state, {
    role: "owner",
    action: "workspace",
    value: "New practice club",
    other: "club",
  });
  assert.equal(state.workspaces.length, 6);
  state = command(state, {
    role: "treasurer",
    action: "supplier",
    value: "New Kit Partner",
    other: "Equipment",
  });
  assert.equal(state.workspaces[0]?.suppliers.length, 13);
  assert.equal(state.workspaces[5]?.suppliers.length, 12);
  assert.equal(command(state, { action: "fixture", target: "team-1", other: "team-1" }), state);
  state = command(state, { action: "fixture", target: "team-1", other: "team-3" });
  assert.equal(state.workspaces[0]?.fixtures.length, 3);
});

test("selection, attendance, fee and safeguarding handovers are explicit local state", () => {
  let state = createDemoState();
  assert.equal(command(state, { role: "player", action: "accept" }), state);
  assert.equal(command(state, { role: "viewer", action: "step", target: "fee" }), state);
  assert.equal(command(state, { role: "owner", action: "step", target: "media" }), state);
  state = command(state, { role: "team_manager", action: "step", target: "selection" });
  state = command(state, { role: "viewer", action: "reply", value: "available" });
  assert.equal(state.workspaces[0]?.responses.viewer, "pending");
  state = command(state, { role: "viewer", action: "accept" });
  state = command(state, { role: "viewer", action: "withdraw" });
  assert.equal(state.workspaces[0]?.responses.viewer, "withdrawn");
  assert.equal(state.workspaces[0]?.responses.player, "pending");
  state = command(state, { role: "treasurer", action: "step", target: "fee" });
  state = command(state, { role: "safeguarding_officer", action: "step", target: "consent" });
  state = command(state, { role: "club_admin", action: "step", target: "media" });
  assert.ok(state.workspaces[0]?.steps.includes("media"));
  assert.ok(state.workspaces[0]?.steps.includes("fee"));
});

test("practice scorer uses actual cricket rules, extras, undo and replay", () => {
  let state = createDemoState();
  const score = (action: string, value = "") => {
    state = command(state, { role: "scorer", action, target: "fixture-1", value });
  };
  score("start");
  score("ball", "4");
  score("ball", "wide");
  score("ball", "no-ball");
  const match = state.workspaces[0]!.matches["fixture-1"]!;
  assert.equal(summarizeInnings(currentInnings(match)).runs, 6);
  assert.equal(summarizeInnings(currentInnings(match)).legalBalls, 1);
  const previous = state;
  score("ball", "wicket");
  assert.equal(state, previous);
  score("undo");
  const restored = restoreDemo(JSON.stringify(state.journal));
  assert.ok(restored);
  const replayed = restored!.workspaces[0]!.matches["fixture-1"]!;
  assert.equal(summarizeInnings(currentInnings(replayed)).runs, 5);
  assert.deepEqual(restored!.journal, state.journal);
  assert.equal(restoreDemo('[{"role":"viewer","action":"ball"}]'), null);
  assert.equal(restoreDemo(JSON.stringify([{ ...state.journal[0], role: "viewer" }])), null);
  assert.equal(createDemoState().workspaces[0]?.matches["fixture-1"], undefined);
});
