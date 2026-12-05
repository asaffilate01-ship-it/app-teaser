import assert from "node:assert/strict";
import test from "node:test";
import { demoStoreFree, visibleDemoStore } from "../src/lib/demo-store.ts";
import { demoLinkedPlayers } from "../src/lib/demo-family.ts";
import { demoSeatCounts, visibleDemoTravel } from "../src/lib/demo-travel.ts";
import { demoAssessments } from "../src/lib/demo-assessments.ts";
import { demoRoles } from "../src/lib/demo-commerce.ts";
import { projectDemoOffice } from "../src/lib/demo-matchday.ts";
import {
  applyDemoCommand,
  createDemoState,
  restoreDemo,
  type DemoCommand,
  type DemoState,
} from "../src/lib/demo-training.ts";

const today = "2026-12-05";
const child = "team-2-player-1";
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

test("club kit reservations and equipment loans share stock and replay after collection", () => {
  let state = createDemoState();
  const free = () => {
    const store = state.workspaces[0]!.store;
    return demoStoreFree(
      store,
      store.items.find((item) => item.id === "kit-helmet")!,
    );
  };
  assert.equal(free(), 3);
  const order = {
    role: "viewer" as const,
    action: "store:order",
    target: "kit-helmet",
    value: child,
    other: JSON.stringify([2, null]),
  };
  assert.equal(act(state, { ...order, value: "team-1-player-1" }), state);
  state = act(state, order);
  assert.equal(free(), 1);
  const loan = {
    action: "store:lend",
    target: "kit-helmet",
    value: child,
    other: JSON.stringify([2, "2027-01-01", today]),
  };
  assert.equal(act(state, loan), state);
  assert.equal(act(state, { action: "store:stock", target: "kit-helmet", value: "2" }), state);
  const id = state.workspaces[0]!.store.orders[0]!.id;
  assert.equal(act(state, { action: "store:order-status", target: id, value: "collected" }), state);
  assert.equal(
    act(state, { role: "viewer", action: "store:order-status", target: id, value: "approved" }),
    state,
  );
  for (const status of ["approved", "paid", "ready", "collected"]) {
    state = act(state, { action: "store:order-status", target: id, value: status });
  }
  assert.equal(state.workspaces[0]!.store.orders[0]?.status, "collected");
  assert.equal(state.workspaces[0]!.store.items.find((item) => item.id === "kit-helmet")?.stock, 2);
  assert.equal(free(), 1);
  assert.equal(
    visibleDemoStore(
      state.workspaces[0]!.store,
      "player",
      "demo-1",
      demoLinkedPlayers(state.workspaces[0]!, "player"),
    ).orders.length,
    0,
  );
  assert.equal(state.workspaces[1]!.store.orders.length, 0);
  assert.deepEqual(
    restoreDemo(JSON.stringify(state.journal))?.workspaces[0]?.store,
    state.workspaces[0]!.store,
  );
});

test("item creation, cancellation, loan issue and condition-checked return require correct roles", () => {
  let state = createDemoState();
  const add = {
    action: "store:add",
    value: JSON.stringify(["equipment", "Practice bat", "Fictional", null, null, [], 3, true]),
  };
  assert.equal(act(state, { ...add, role: "viewer" }), state);
  state = act(state, add);
  const item = state.workspaces[0]!.store.items.at(-1)!;
  const order = {
    role: "viewer" as const,
    action: "store:order",
    target: item.id,
    value: child,
    other: "[1,null]",
  };
  state = act(state, order);
  const id = state.workspaces[0]!.store.orders.at(-1)!.id;
  state = act(state, {
    role: "viewer",
    action: "store:order-status",
    target: id,
    value: "cancelled",
  });
  assert.equal(demoStoreFree(state.workspaces[0]!.store, item), 3);
  const issue = {
    action: "store:lend",
    target: item.id,
    value: child,
    other: JSON.stringify([1, "2027-01-01", today]),
  };
  assert.equal(act(state, { ...issue, role: "player" }), state);
  state = act(state, issue);
  const loan = state.workspaces[0]!.store.loans.at(-1)!;
  const projected = projectDemoOffice(state.workspaces[0]!, "viewer", Date.parse(today));
  assert.ok(projected.data.loans.some((row) => row.id === loan.id));
  assert.ok(
    !projectDemoOffice(state.workspaces[0]!, "player", Date.parse(today)).data.loans.some(
      (row) => row.id === loan.id,
    ),
  );
  const returned = {
    action: "store:return",
    target: loan.id,
    value: "Good practice condition",
    other: today,
  };
  assert.equal(act(state, { ...returned, value: " " }), state);
  assert.equal(act(state, { ...returned, role: "viewer" }), state);
  state = act(state, returned);
  assert.equal(demoStoreFree(state.workspaces[0]!.store, item), 3);
  assert.equal(act(state, returned), state);
  assert.ok(
    demoAssessments(state.workspaces[0]!, "team_manager", state.journal, today).find(
      (task) => task.id === "loan",
    )?.complete,
  );
});

test("safe junior travel requires approval and linked guardian consent; revocation removes active seats", () => {
  let state = createDemoState();
  const request = {
    role: "viewer" as const,
    action: "travel:request",
    target: "practice-ride-2",
    value: child,
    other: JSON.stringify([true, today]),
  };
  assert.equal(act(state, request), state);
  const approve = {
    action: "travel:approve",
    target: "practice-team_manager",
    value: JSON.stringify([null, "Fictional check reviewed"]),
    other: today,
  };
  assert.equal(act(state, approve), state);
  state = act(state, { ...approve, role: "safeguarding_officer" });
  assert.equal(act(state, { ...request, other: JSON.stringify([false, today]) }), state);
  assert.equal(act(state, { ...request, role: "player" }), state);
  state = act(state, request);
  const booking = state.workspaces[0]!.travel.bookings[0]!;
  assert.equal(demoSeatCounts(state.workspaces[0]!.travel)["practice-ride-2"], 2);
  assert.equal(act(state, request), state);
  const confirm = { action: "travel:seat", target: booking.id, value: "confirmed", other: today };
  assert.equal(act(state, { ...confirm, role: "viewer" }), state);
  state = act(state, confirm);
  assert.equal(state.workspaces[0]!.travel.bookings[0]?.status, "confirmed");
  const projection = projectDemoOffice(state.workspaces[0]!, "viewer", Date.parse(today));
  assert.equal(projection.data.rideBookings[0]?.guardian_consent, true);
  assert.equal(
    visibleDemoTravel(
      state.workspaces[0]!.travel,
      "player",
      new Set(["fixture-2"]),
      today,
      demoLinkedPlayers(state.workspaces[0]!, "player"),
    ).rideBookings.length,
    0,
  );
  assert.ok(
    demoAssessments(state.workspaces[0]!, "viewer", state.journal, today).find(
      (task) => task.id === "safe-seat",
    )?.complete,
  );
  const driver = state.workspaces[0]!.travel.drivers[0]!;
  state = act(state, {
    role: "safeguarding_officer",
    action: "travel:revoke",
    target: driver.id,
    other: today,
  });
  assert.equal(state.workspaces[0]!.travel.bookings[0]?.status, "cancelled");
  assert.equal(demoSeatCounts(state.workspaces[0]!.travel)["practice-ride-2"], 3);
  assert.equal(act(state, request), state);
  assert.equal(
    demoAssessments(state.workspaces[0]!, "viewer", state.journal, today).find(
      (task) => task.id === "safe-seat",
    )?.complete,
    false,
  );
  assert.deepEqual(
    restoreDemo(JSON.stringify(state.journal))?.workspaces[0]?.travel,
    state.workspaces[0]!.travel,
  );
});

test("each persona gets practical assessments, not credit from old walkthrough or seed flags", () => {
  const state = createDemoState();
  for (const role of demoRoles) {
    const tasks = demoAssessments(state.workspaces[0]!, role, state.journal, today, "supplier-1");
    assert.ok(tasks.length > 0, role);
    assert.ok(
      tasks.every((task) => !task.complete),
      role,
    );
  }
  const old = act(state, { role: "owner", action: "step", target: "kit" });
  assert.ok(old.workspaces[0]!.steps.includes("kit"));
  assert.ok(
    demoAssessments(old.workspaces[0]!, "owner", old.journal, today).every(
      (task) => !task.complete,
    ),
  );
  const draft = act(state, { role: "owner", action: "fixture", target: "team-1", other: "team-3" });
  assert.equal(
    demoAssessments(draft.workspaces[0]!, "owner", draft.journal, today).find(
      (task) => task.id === "new-fixture",
    )?.complete,
    false,
  );
});
