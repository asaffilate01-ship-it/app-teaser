import assert from "node:assert/strict";
import test from "node:test";
import {
  availableDemoUnits,
  demoOrderActions,
  demoRoles,
  orderTotalMinor,
  parseDemoPrice,
  visibleDemoCommerce,
} from "../src/lib/demo-commerce.ts";
import {
  applyDemoCommand,
  createDemoState,
  restoreDemo,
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

test("all seeded suppliers have offers and an isolated order queue", () => {
  const state = createDemoState();
  assert.equal(demoRoles.length, 11);
  for (const workspace of state.workspaces) {
    assert.equal(workspace.commerce.offers.length, 24);
    assert.equal(workspace.commerce.orders.length, 2);
    for (const supplier of workspace.suppliers) {
      const visible = visibleDemoCommerce(workspace.commerce, "supplier", supplier.id);
      assert.equal(visible.offers.length, 2);
      assert.ok(visible.orders.every((order) => order.supplierId === supplier.id));
    }
    assert.equal(visibleDemoCommerce(workspace.commerce, "player").orders.length, 0);
  }
});

test("catalogue additions are supplier-scoped and retained through journal replay", () => {
  let state = createDemoState();
  const offer = {
    role: "supplier" as const,
    supplierId: "supplier-1",
    action: "commerce:offer",
    target: "supplier-1",
    value: "Practice bat",
    other: "1250:4",
  };
  assert.equal(command(state, { ...offer, target: "supplier-2" }), state);
  assert.equal(command(state, { ...offer, role: "viewer" }), state);
  assert.equal(command(state, { ...offer, other: "0:4" }), state);
  assert.equal(command(state, { ...offer, other: "1250:0" }), state);
  state = command(state, offer);
  assert.equal(state.workspaces[0]?.commerce.offers.length, 25);
  assert.equal(state.workspaces[1]?.commerce.offers.length, 24);
  assert.equal(command(state, offer), state);
  const created = state.workspaces[0]!.commerce.offers.at(-1)!;
  assert.equal(created.unitMinor, 1250);
  assert.equal(created.capacity, 4);
  assert.equal(
    command(state, {
      role: "supplier",
      supplierId: "supplier-2",
      action: "commerce:restock",
      target: created.id,
      value: "2",
    }),
    state,
  );
  state = command(state, {
    role: "supplier",
    supplierId: "supplier-1",
    action: "commerce:restock",
    target: created.id,
    value: "2",
  });
  assert.equal(state.workspaces[0]?.commerce.offers.at(-1)?.capacity, 6);
  const restored = restoreDemo(JSON.stringify(state.journal));
  assert.deepEqual(restored?.workspaces[0]?.commerce, state.workspaces[0]?.commerce);
  assert.equal(parseDemoPrice("12.50"), 1250);
  assert.equal(parseDemoPrice("12.5"), 1250);
  assert.equal(parseDemoPrice("0.001"), null);
  assert.equal(parseDemoPrice("-1"), null);
  assert.equal(parseDemoPrice("1e3"), null);
});

test("order request reserves stock and cancellation releases it without allowing overselling", () => {
  let state = createDemoState();
  const offer = state.workspaces[0]!.commerce.offers[0]!;
  const request = { action: "commerce:request", target: offer.id, value: "23" };
  assert.equal(availableDemoUnits(state.workspaces[0]!.commerce, offer), 23);
  assert.equal(command(state, { ...request, role: "viewer" }), state);
  state = command(state, { ...request, role: "team_manager" });
  assert.equal(availableDemoUnits(state.workspaces[0]!.commerce, offer), 0);
  assert.equal(command(state, { ...request, value: "1" }), state);
  const order = state.workspaces[0]!.commerce.orders.at(-1)!;
  assert.equal(orderTotalMinor(order), 27600);
  state = command(state, {
    role: "club_admin",
    action: "commerce:transition",
    target: order.id,
    value: "cancel",
  });
  assert.equal(availableDemoUnits(state.workspaces[0]!.commerce, offer), 23);
  assert.equal(state.workspaces[1]!.commerce.orders.length, 2);
});

test("supplier, manager and treasurer must complete the correct ordered handover", () => {
  let state = createDemoState();
  const transition = (role: DemoCommand["role"], value: string, supplierId?: string) =>
    command(state, {
      role,
      ...(supplierId ? { supplierId } : {}),
      action: "commerce:transition",
      target: "sample-order-1",
      value,
    });
  assert.equal(transition("supplier", "accept", "supplier-2"), state);
  assert.equal(transition("supplier", "fulfil", "supplier-1"), state);
  assert.equal(transition("treasurer", "settle"), state);
  state = transition("supplier", "accept", "supplier-1");
  assert.equal(state.workspaces[0]!.commerce.orders[0]?.status, "accepted");
  assert.equal(transition("supplier", "accept", "supplier-1"), state);
  state = transition("supplier", "fulfil", "supplier-1");
  assert.equal(transition("supplier", "settle", "supplier-1"), state);
  state = transition("team_manager", "receive");
  assert.equal(transition("team_manager", "settle"), state);
  state = transition("treasurer", "settle");
  const order = state.workspaces[0]!.commerce.orders[0]!;
  assert.equal(order.status, "settled");
  assert.deepEqual(demoOrderActions(order, "owner"), []);
  assert.equal(
    availableDemoUnits(state.workspaces[0]!.commerce, state.workspaces[0]!.commerce.offers[0]!),
    23,
  );
  assert.deepEqual(
    restoreDemo(JSON.stringify(state.journal))?.workspaces[0]?.commerce,
    state.workspaces[0]?.commerce,
  );
  assert.equal(
    restoreDemo(JSON.stringify([{ ...state.journal[0], supplierId: "supplier-2" }])),
    null,
  );
  assert.equal(
    command(state, {
      role: "supplier",
      supplierId: "supplier-1",
      action: "team",
      value: "Forbidden",
    }),
    state,
  );
});
