import assert from "node:assert/strict";
import test from "node:test";
import { demoFeeBalance, visibleDemoFinance } from "../src/lib/demo-finance.ts";
import { demoLinkedPlayers } from "../src/lib/demo-family.ts";
import {
  applyDemoCommand,
  createDemoState,
  restoreDemo,
  type DemoCommand,
  type DemoState,
} from "../src/lib/demo-training.ts";

function act(state: DemoState, input: Partial<DemoCommand>) {
  return applyDemoCommand(state, {
    workspaceId: "demo-1",
    role: "treasurer",
    action: "",
    target: "",
    value: "",
    other: "",
    ...input,
  });
}

test("member fees stay scoped and claims reserve only the remaining balance", () => {
  const initial = createDemoState();
  const finance = initial.workspaces[0]!.finance;
  assert.deepEqual(
    visibleDemoFinance(
      finance,
      "viewer",
      demoLinkedPlayers(initial.workspaces[0]!, "viewer"),
    ).fees.map((fee) => fee.id),
    ["fee-2"],
  );
  assert.equal(visibleDemoFinance(finance, "supplier", []).fees.length, 0);
  assert.equal(
    act(initial, { role: "viewer", action: "finance:claim", target: "fee-1", value: "5" }),
    initial,
  );
  const state = act(initial, {
    role: "player",
    action: "finance:claim",
    target: "fee-1",
    value: "5.50",
  });
  const updated = state.workspaces[0]!.finance;
  assert.equal(demoFeeBalance(updated, updated.fees[0]!).claimableMinor, 650);
  assert.equal(demoFeeBalance(updated, updated.fees[0]!).paidMinor, 0);
  assert.equal(act(state, { action: "finance:record", target: "fee-1", value: "7" }), state);
  assert.equal(state.workspaces[1]!.finance.claims.length, 0);
});

test("treasurer reviews claims once and rejected claims release their reservation", () => {
  let state = createDemoState();
  state = act(state, {
    role: "viewer",
    action: "finance:claim",
    target: "fee-2",
    value: "8",
  });
  const claim = state.workspaces[0]!.finance.claims[0]!;
  assert.equal(
    act(state, { role: "viewer", action: "finance:review", target: claim.id, value: "approve" }),
    state,
  );
  state = act(state, { action: "finance:review", target: claim.id, value: "reject" });
  assert.equal(state.workspaces[0]!.finance.claims[0]?.status, "rejected");
  state = act(state, {
    role: "viewer",
    action: "finance:claim",
    target: "fee-2",
    value: "18",
  });
  const second = state.workspaces[0]!.finance.claims[1]!;
  state = act(state, { action: "finance:review", target: second.id, value: "approve" });
  const finance = state.workspaces[0]!.finance;
  assert.equal(finance.receipts.length, 1);
  assert.equal(demoFeeBalance(finance, finance.fees[1]!).outstandingMinor, 0);
  assert.equal(
    act(state, { action: "finance:review", target: second.id, value: "approve" }),
    state,
  );
  assert.deepEqual(restoreDemo(JSON.stringify(state.journal))?.workspaces[0]?.finance, finance);
});

test("new roster players can receive charges and partial manual practice receipts", () => {
  let state = createDemoState();
  state = act(state, {
    role: "club_admin",
    action: "player",
    target: "team-1",
    value: "New trainee",
  });
  const player = state.workspaces[0]!.teams[0]!.players.at(-1)!;
  state = act(state, {
    action: "finance:charge",
    target: player.id,
    value: "Nets",
    other: "24.75",
  });
  const fee = state.workspaces[0]!.finance.fees.at(-1)!;
  assert.equal(fee.amountMinor, 2475);
  state = act(state, { action: "finance:record", target: fee.id, value: "10" });
  assert.equal(demoFeeBalance(state.workspaces[0]!.finance, fee).outstandingMinor, 1475);
  assert.equal(act(state, { action: "finance:record", target: fee.id, value: "14.751" }), state);
});
