import assert from "node:assert/strict";
import test from "node:test";
import { demoLinkedPlayers, demoIsJunior } from "../src/lib/demo-family.ts";
import { projectDemoOffice } from "../src/lib/demo-matchday.ts";
import { visibleDemoFinance } from "../src/lib/demo-finance.ts";
import { visibleDemoCoaching } from "../src/lib/demo-coaching.ts";
import { demoAssessments } from "../src/lib/demo-assessments.ts";
import { demoSeatCounts } from "../src/lib/demo-travel.ts";
import {
  applyDemoCommand,
  createDemoState,
  restoreDemo,
  type DemoCommand,
  type DemoState,
} from "../src/lib/demo-training.ts";

const today = "2026-12-05";
const stamp = today + "T10:00:00.000Z";
function act(state: DemoState, input: Partial<DemoCommand>) {
  return applyDemoCommand(state, {
    workspaceId: "demo-1",
    role: "club_admin",
    action: "",
    target: "",
    value: "",
    other: "",
    ...input,
  });
}

test("a new junior and multiple guardians drive current family access across real practice records", () => {
  let state = createDemoState();
  state = act(state, {
    action: "player",
    target: "team-1",
    value: "Practice dependant",
    other: "junior",
  });
  const child = state.workspaces[0]!.teams[0]!.players.at(-1)!.id;
  const workspace = () => state.workspaces[0]!;
  assert.ok(demoIsJunior(workspace(), child));
  const link = { action: "family:link", target: child, value: "practice-viewer", other: "parent" };
  assert.equal(act(state, { ...link, role: "viewer" }), state);
  assert.equal(act(state, { ...link, value: "practice-unknown" }), state);
  assert.equal(act(state, { ...link, other: "unknown" }), state);
  assert.equal(act(state, { ...link, workspaceId: "demo-2" }), state);
  state = act(state, link);
  assert.equal(act(state, link), state);
  state = act(state, { ...link, value: "practice-player", other: "guardian" });
  assert.deepEqual(
    demoLinkedPlayers(workspace(), "viewer").sort(),
    [child, "team-2-player-1"].sort(),
  );
  assert.deepEqual(
    demoLinkedPlayers(workspace(), "player").sort(),
    [child, "team-1-player-1"].sort(),
  );
  assert.equal(demoLinkedPlayers(state.workspaces[1]!, "viewer").length, 1);
  assert.ok(
    demoAssessments(workspace(), "club_admin", state.journal, today).find(
      (row) => row.id === "family-access",
    )?.complete,
  );

  const reply = {
    role: "viewer" as const,
    action: "matchday:reply",
    target: "fixture-1",
    value: child,
    other: "available",
  };
  state = act(state, reply);
  state = act(state, {
    role: "team_manager",
    action: "matchday:slot",
    target: "fixture-1",
    value: child,
    other: "playing",
  });
  state = act(state, {
    role: "team_manager",
    action: "matchday:publish",
    target: "fixture-1",
    value: "6",
    other: stamp,
  });
  state = act(state, { ...reply, action: "matchday:response", other: "accepted" });
  const profile = () => projectDemoOffice(workspace(), "viewer", Date.parse(stamp));
  assert.ok(profile().data.myPlayerIds.includes(child));
  assert.ok(profile().data.events.some((event) => event.id === "fixture-1"));
  assert.ok(profile().data.availability.some((row) => row.player_id === child));
  assert.ok(profile().data.selections.some((row) => row.player_id === child));

  state = act(state, {
    role: "treasurer",
    action: "finance:charge",
    target: child,
    value: "Practice fee",
    other: "15",
  });
  const fee = workspace().finance.fees.at(-1)!;
  const claim = { role: "viewer" as const, action: "finance:claim", target: fee.id, value: "5" };
  state = act(state, claim);
  state = act(state, {
    role: "treasurer",
    action: "finance:review",
    target: workspace().finance.claims.at(-1)!.id,
    value: "approve",
  });
  const goal = {
    role: "viewer" as const,
    action: "coaching:goal",
    target: child,
    value: "Practice footwork",
    other: "",
  };
  state = act(state, goal);
  state = act(state, {
    role: "team_manager",
    action: "store:lend",
    target: "kit-helmet",
    value: child,
    other: JSON.stringify([1, null, today]),
  });
  state = act(state, {
    role: "viewer",
    action: "store:order",
    target: "kit-shirt",
    value: child,
    other: '[1,"M"]',
  });
  const order = workspace().store.orders.at(-1)!;
  assert.ok(profile().data.loans.some((row) => row.player_id === child));
  assert.ok(profile().data.orders.some((row) => row.id === order.id));
  assert.ok(
    visibleDemoCoaching(workspace(), "viewer").goals.some((row) => row.player_id === child),
  );

  const consent = {
    role: "safeguarding_officer" as const,
    action: "consent:record",
    target: child,
    value: '["granted","granted","pending","granted"]',
    other: stamp,
  };
  assert.equal(act(state, consent), state);
  state = act(state, {
    role: "safeguarding_officer",
    action: "travel:approve",
    target: "practice-team_manager",
    value: '[null,"Fictional check reviewed"]',
    other: today,
  });
  const ride = {
    role: "viewer" as const,
    action: "travel:request",
    target: "practice-ride-1",
    value: child,
    other: JSON.stringify([true, today]),
  };
  assert.equal(act(state, { ...ride, other: JSON.stringify([false, today]) }), state);
  state = act(state, ride);
  const seat = workspace().travel.bookings.at(-1)!;
  state = act(state, {
    role: "team_manager",
    action: "travel:seat",
    target: seat.id,
    value: "confirmed",
    other: today,
  });
  assert.equal(workspace().travel.bookings.at(-1)?.status, "confirmed");
  assert.equal(demoSeatCounts(workspace().travel)["practice-ride-1"], 2);

  const remove = {
    action: "family:unlink",
    target: workspace().travel.guardians.find(
      (row) => row.player_id === child && row.user_id === "practice-viewer",
    )!.id,
  };
  assert.equal(act(state, { ...remove, role: "player" }), state);
  state = act(state, remove);
  assert.equal(act(state, remove), state);
  assert.ok(!profile().data.myPlayerIds.includes(child));
  assert.ok(!profile().data.events.some((event) => event.id === "fixture-1"));
  assert.ok(!profile().data.loans.some((row) => row.player_id === child));
  assert.ok(!profile().data.orders.some((row) => row.id === order.id));
  assert.ok(
    !visibleDemoCoaching(workspace(), "viewer").goals.some((row) => row.player_id === child),
  );
  assert.ok(
    !visibleDemoFinance(
      workspace().finance,
      "viewer",
      demoLinkedPlayers(workspace(), "viewer"),
    ).fees.some((row) => row.id === fee.id),
  );
  assert.equal(act(state, { ...reply, other: "unavailable" }), state);
  assert.equal(act(state, claim), state);
  assert.equal(act(state, goal), state);
  assert.equal(act(state, ride), state);
  assert.equal(
    act(state, {
      role: "viewer",
      action: "store:order-status",
      target: order.id,
      value: "cancelled",
    }),
    state,
  );
  assert.equal(workspace().travel.bookings.at(-1)?.status, "cancelled");
  assert.equal(demoSeatCounts(workspace().travel)["practice-ride-1"], 3);
  assert.equal(workspace().finance.receipts.length, 1);
  assert.ok(demoLinkedPlayers(workspace(), "player").includes(child));
  assert.ok(
    visibleDemoCoaching(workspace(), "player").goals.some((row) => row.player_id === child),
  );
  assert.ok(
    !demoAssessments(workspace(), "club_admin", state.journal, today).find(
      (row) => row.id === "family-access",
    )?.complete,
  );
  const restored = restoreDemo(JSON.stringify(state.journal));
  assert.deepEqual(restored?.workspaces[0], workspace());
});

test("removing the final parent link does not fall back to the old hard-coded child", () => {
  let state = createDemoState();
  state = act(state, { action: "family:unlink", target: "practice-guardian" });
  const workspace = state.workspaces[0]!;
  assert.deepEqual(demoLinkedPlayers(workspace, "viewer"), []);
  const projection = projectDemoOffice(workspace, "viewer", Date.parse(stamp), true);
  assert.equal(projection.data.events.length, 0);
  assert.equal(projection.data.loans.length, 0);
  assert.equal(projection.data.rides.length, 0);
  assert.equal(visibleDemoCoaching(workspace, "viewer").sessions.length, 0);
  assert.equal(visibleDemoFinance(workspace.finance, "viewer", []).fees.length, 0);
  assert.equal(
    act(state, { role: "viewer", action: "finance:claim", target: "fee-2", value: "5" }),
    state,
  );
  assert.equal(
    act(state, {
      role: "viewer",
      action: "matchday:reply",
      target: "fixture-2",
      value: "team-2-player-1",
      other: "available",
    }),
    state,
  );
});
