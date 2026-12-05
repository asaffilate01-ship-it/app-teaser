import assert from "node:assert/strict";
import test from "node:test";
import { demoBusySlots, demoGroundKey, projectDemoBookings } from "../src/lib/demo-bookings.ts";
import { demoAssessments } from "../src/lib/demo-assessments.ts";
import {
  applyDemoCommand,
  createDemoState,
  restoreDemo,
  type DemoCommand,
  type DemoState,
} from "../src/lib/demo-training.ts";

const start = "2027-02-01T10:00:00.000Z";
const end = "2027-02-01T12:00:00.000Z";
const today = "2026-12-05";
const key = demoGroundKey("demo-2", "ground-1");
function act(state: DemoState, input: Partial<DemoCommand>) {
  return applyDemoCommand(state, {
    workspaceId: "demo-1",
    role: "team_manager",
    action: "",
    target: "",
    value: "",
    other: "",
    ...input,
  });
}
function request(title = "Practice nets", from = start, to = end) {
  return {
    action: "booking:request",
    target: key,
    value: JSON.stringify([title, "nets", from, to, "Fictional private note"]),
    other: "external",
  };
}
function projection(state: DemoState, id: string, role: DemoCommand["role"]) {
  return projectDemoBookings(
    state.workspaces,
    state.workspaces.find((item) => item.id === id)!,
    role,
  );
}
function decide(state: DemoState, id: string, value = "approved") {
  return act(state, {
    workspaceId: "demo-2",
    role: "club_admin",
    action: "booking:decision",
    target: id,
    value,
  });
}

test("real booking interface projects distinct grounds, role-gated requests and shared approvals", () => {
  let state = createDemoState();
  assert.equal(projection(state, "demo-1", "team_manager").bookableGrounds.length, 4);
  assert.notEqual(projection(state, "demo-1", "team_manager").grounds[0]?.id, key);
  assert.equal(act(state, { ...request(), role: "viewer" }), state);
  assert.equal(act(state, { ...request(), other: "own" }), state);
  assert.equal(act(state, { ...request(), target: "demo-2:ground-2" }), state);
  state = act(state, request());
  assert.equal(act(state, request()), state);
  const row = state.workspaces[1]!.groundBookings.records[0]!;
  assert.equal(row.status, "requested");
  assert.equal(state.workspaces[0]!.groundBookings.records.length, 0);
  assert.equal(projection(state, "demo-1", "team_manager").bookings[0]?.id, row.id);
  assert.equal(projection(state, "demo-2", "club_admin").bookings[0]?.id, row.id);
  assert.equal(projection(state, "demo-3", "owner").bookings.length, 0);
  assert.equal(
    act(state, { role: "owner", action: "booking:decision", target: row.id, value: "approved" }),
    state,
  );
  assert.equal(
    act(state, {
      workspaceId: "demo-2",
      action: "booking:decision",
      target: row.id,
      value: "approved",
    }),
    state,
  );
  state = decide(state, row.id);
  assert.equal(projection(state, "demo-1", "team_manager").bookings[0]?.status, "approved");
  const slots = demoBusySlots(state.workspaces, "demo-3", "coach", key, start, end);
  assert.deepEqual(slots, [{ starts_at: start, ends_at: end }]);
  assert.equal(
    projection(state, "demo-2", "team_manager").bookings[0]?.title,
    "Reserved ground time",
  );
  assert.equal(projection(state, "demo-2", "team_manager").bookings[0]?.note, null);
  assert.equal(demoBusySlots(state.workspaces, "demo-3", "viewer", key, start, end), null);
  assert.ok(
    demoAssessments(
      state.workspaces[0]!,
      "team_manager",
      state.journal,
      today,
      undefined,
      projection(state, "demo-1", "team_manager").bookings,
    ).find((task) => task.id === "ground-request")?.complete,
  );
  assert.ok(
    demoAssessments(state.workspaces[1]!, "club_admin", state.journal, today).find(
      (task) => task.id === "ground-host",
    )?.complete,
  );
  assert.deepEqual(
    restoreDemo(JSON.stringify(state.journal))?.workspaces.map((item) => item.groundBookings),
    state.workspaces.map((item) => item.groundBookings),
  );
});

test("competing requests cannot both be approved, and cancellation releases an interval", () => {
  let state = createDemoState();
  state = act(state, request());
  state = act(state, { ...request("Other nets"), workspaceId: "demo-3", role: "coach" });
  const [first, second] = state.workspaces[1]!.groundBookings.records;
  assert.ok(first && second);
  state = decide(state, first.id);
  assert.equal(decide(state, second.id), state);
  assert.equal(act(state, { ...request("New conflict"), workspaceId: "demo-4" }), state);
  const adjacent = act(state, {
    ...request("Adjacent", end, "2027-02-01T14:00:00.000Z"),
    workspaceId: "demo-4",
  });
  assert.notEqual(adjacent, state);
  assert.equal(
    act(state, {
      workspaceId: "demo-3",
      role: "owner",
      action: "booking:cancel",
      target: first.id,
    }),
    state,
  );
  assert.equal(
    act(state, { workspaceId: "demo-2", action: "booking:cancel", target: first.id }),
    state,
  );
  state = act(state, { action: "booking:cancel", target: first.id });
  assert.deepEqual(demoBusySlots(state.workspaces, "demo-3", "coach", key, start, end), []);
  state = decide(state, second.id);
  assert.equal(state.workspaces[1]!.groundBookings.records[1]?.status, "approved");
  assert.equal(projection(state, "demo-1", "team_manager").bookings[0]?.status, "cancelled");
  assert.equal(
    demoAssessments(
      state.workspaces[0]!,
      "team_manager",
      state.journal,
      today,
      undefined,
      projection(state, "demo-1", "team_manager").bookings,
    ).find((task) => task.id === "ground-request")?.complete,
    false,
  );
});

test("ground opening, closure and new ground creation preserve scoped history", () => {
  let state = createDemoState();
  const directory = { action: "booking:directory", target: key, value: "[false,null]" };
  assert.equal(act(state, { ...directory, role: "owner" }), state);
  state = act(state, request());
  state = act(state, { ...directory, workspaceId: "demo-2", role: "club_admin" });
  assert.equal(projection(state, "demo-1", "team_manager").bookableGrounds.length, 3);
  assert.equal(act(state, request("Closed ground")), state);
  assert.equal(demoBusySlots(state.workspaces, "demo-1", "coach", key, start, end), null);
  assert.ok(projection(state, "demo-1", "team_manager").groundLabels[key]);
  state = act(state, { role: "owner", action: "ground", value: "Practice nets extension" });
  const ground = state.workspaces[0]!.grounds.at(-1)!;
  const newKey = demoGroundKey("demo-1", ground.id);
  assert.equal(projection(state, "demo-1", "owner").grounds.at(-1)?.bookable, false);
  state = act(state, {
    role: "owner",
    action: "booking:directory",
    target: newKey,
    value: '[true,"Fictional nets"]',
  });
  assert.ok(
    projection(state, "demo-2", "club_admin").bookableGrounds.some(
      (item) => item.ground_id === newKey,
    ),
  );
  const own = { role: "owner" as const, ...request("Own nets"), target: newKey, other: "own" };
  state = act(state, own);
  assert.equal(state.workspaces[0]!.groundBookings.records[0]?.status, "approved");
  assert.equal(
    act(state, { ...own, value: JSON.stringify(["Invalid", "nets", end, start, null]) }),
    state,
  );
  assert.deepEqual(
    restoreDemo(JSON.stringify(state.journal))?.workspaces[0]?.groundBookings,
    state.workspaces[0]?.groundBookings,
  );
});
