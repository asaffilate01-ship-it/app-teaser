import assert from "node:assert/strict";
import test from "node:test";
import {
  applyDemoCommand,
  createDemoState,
  restoreDemo,
  type DemoCommand,
  type DemoState,
} from "../src/lib/demo-training.ts";
import { demoSelectionResponse, projectDemoOffice } from "../src/lib/demo-matchday.ts";

function act(state: DemoState, input: Partial<DemoCommand>) {
  return applyDemoCommand(state, {
    workspaceId: "demo-1",
    role: "team_manager",
    action: "",
    target: "fixture-1",
    value: "",
    other: "",
    ...input,
  });
}

const stamp = "2026-12-05T10:00:00.000Z";
const player = "team-1-player-1";

test("shared match-day projections scope members and keep draft selections private", () => {
  const initial = createDemoState();
  const workspace = initial.workspaces[0]!;
  const before = projectDemoOffice(workspace, "player", Date.parse(stamp));
  assert.deepEqual(before.data.myPlayerIds, [player]);
  assert.equal(before.data.events.length, 1);
  assert.equal(before.data.selections.length, 0);
  const manager = projectDemoOffice(workspace, "team_manager", Date.parse(stamp));
  assert.equal(manager.data.events.length, 2);
  assert.ok(manager.data.selections.length > 0);
  assert.equal(
    act(initial, { role: "viewer", action: "matchday:reply", value: player, other: "available" }),
    initial,
  );
  const state = act(initial, {
    role: "player",
    action: "matchday:reply",
    value: player,
    other: "available",
  });
  assert.equal(
    projectDemoOffice(
      state.workspaces[0]!,
      "team_manager",
      Date.parse(stamp),
    ).data.availability.find((reply) => reply.player_id === player)?.status,
    "available",
  );
  assert.ok(
    !state.workspaces[1]!.matchday.availability.some((reply) => reply.player_id === player),
  );
});

test("production selection rules protect publication and reset responses on revision", () => {
  let state = createDemoState();
  assert.equal(act(state, { action: "matchday:order", value: player, other: "2:6" }), state);
  assert.equal(
    act(state, { action: "matchday:slot", value: "team-2-player-1", other: "playing" }),
    state,
  );
  state = act(state, {
    action: "matchday:slot",
    value: "team-1-player-5",
    other: "playing",
  });
  state = act(state, { action: "matchday:publish", value: "6", other: stamp });
  const published = state;
  assert.equal(act(state, { action: "matchday:slot", value: player, other: "remove" }), published);
  assert.equal(
    projectDemoOffice(state.workspaces[0]!, "player", Date.parse(stamp)).data.selections.length,
    5,
  );
  state = act(state, {
    role: "player",
    action: "matchday:response",
    value: player,
    other: "accepted",
  });
  assert.equal(
    demoSelectionResponse(state.workspaces[0]!.matchday, "fixture-1", player),
    "accepted",
  );
  state = act(state, { action: "matchday:unpublish" });
  assert.equal(
    demoSelectionResponse(state.workspaces[0]!.matchday, "fixture-1", player),
    "pending",
  );
  assert.deepEqual(
    restoreDemo(JSON.stringify(state.journal))?.workspaces[0]?.matchday,
    state.workspaces[0]!.matchday,
  );
});

test("a published home lineup is carried into a real practice match snapshot", () => {
  let state = createDemoState();
  state = act(state, { action: "matchday:publish", value: "6", other: stamp });
  state = act(state, { role: "scorer", action: "start" });
  const match = state.workspaces[0]!.matches["fixture-1"]!;
  assert.equal(match.teams[0].players.length, 4);
  state = act(state, { action: "matchday:unpublish" });
  state = act(state, { action: "matchday:slot", value: "team-1-player-5", other: "playing" });
  assert.equal(state.workspaces[0]!.matches["fixture-1"], match);
});

test("dated generated fixtures appear in the shared planner with their saved venue and time", () => {
  let state = createDemoState();
  const start = "2027-01-10T13:00:00.000Z";
  state = act(state, {
    role: "owner",
    action: "fixture",
    target: "team-1",
    other: "team-3",
    value: JSON.stringify([start, "ground-1", "Round 2"]),
  });
  const workspace = state.workspaces[0]!;
  const fixture = workspace.fixtures.at(-1)!;
  const projected = projectDemoOffice(workspace, "team_manager", Date.parse(stamp));
  const event = projected.data.events.find((item) => item.id === fixture.id);
  assert.equal(event?.starts_at, start);
  assert.equal(event?.location, "Practice Pavilion");
});
