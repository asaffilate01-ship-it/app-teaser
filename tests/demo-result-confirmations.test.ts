import assert from "node:assert/strict";
import test from "node:test";
import { demoAssessments } from "../src/lib/demo-assessments.ts";
import { practiceConfirmationsComplete } from "../src/lib/demo-result-confirmations.ts";
import {
  applyDemoCommand,
  createDemoState,
  demoLeagueTable,
  demoResultReviewHistory,
  restoreDemo,
  type DemoCommand,
  type DemoState,
} from "../src/lib/demo-training.ts";

const fixture = "fixture-1";
function command(state: DemoState, input: Partial<DemoCommand>) {
  return applyDemoCommand(state, {
    workspaceId: "demo-1",
    role: "league_admin",
    action: "result:review",
    target: fixture,
    value: "",
    other: "",
    ...input,
  });
}
function scored() {
  let state = createDemoState();
  const score = (action: string, value = "") => {
    state = command(state, { role: "scorer", action, value });
  };
  score("start");
  for (let i = 0; i < 12; i++) score("ball", "0");
  score("next");
  score("ball", "1");
  score("next");
  return state;
}

test("requested confirmations require separate representatives and a competition approver", () => {
  let state = scored();
  const request = { action: "result:request-confirmations" };
  assert.equal(command(state, { ...request, role: "club_admin" }), state);
  state = command(state, request);
  const round = state.workspaces[0]!.resultConfirmations[fixture]!.round;
  const home = { action: "result:confirm", role: "club_admin" as const, value: round };
  const away = { ...home, role: "team_manager" as const };
  assert.equal(command(state, request), state);
  assert.equal(command(state, {}), state);
  assert.equal(command(state, { ...home, role: "owner" }), state);
  assert.equal(command(state, { ...home, workspaceId: "demo-2" }), state);
  state = command(state, home);
  assert.equal(command(state, home), state);
  assert.equal(command(state, {}), state);
  state = command(state, away);
  assert.equal(command(state, { role: "club_admin" }), state);
  assert.equal(demoLeagueTable(state.workspaces[0]!).counted, 0);
  state = command(state, {});
  assert.equal(demoLeagueTable(state.workspaces[0]!).counted, 1);
  const evidence = (role: DemoCommand["role"], id: string) =>
    demoAssessments(state.workspaces[0]!, role, state.journal, "2026-12-08").find(
      (row) => row.id === id,
    )?.complete;
  assert.equal(evidence("league_admin", "dual-confirmation"), true);
  assert.equal(evidence("club_admin", "confirm-side"), true);
  assert.equal(evidence("team_manager", "confirm-side"), true);
  assert.equal(command(state, { role: "club_admin", action: "result:reopen" }), state);
  const restored = restoreDemo(JSON.stringify(state.journal));
  assert.ok(restored);
  assert.deepEqual(
    restored!.workspaces[0]?.resultConfirmations,
    state.workspaces[0]?.resultConfirmations,
  );
  assert.deepEqual(
    demoResultReviewHistory(state.workspaces[0]!, state.journal).map((row) => row.action),
    ["requested", "confirmed", "confirmed", "approved"],
  );
  assert.deepEqual(demoResultReviewHistory(state.workspaces[1]!, state.journal), []);
});

test("disputes and corrections invalidate old rounds without bypassing approval", () => {
  let state = command(scored(), { action: "result:request-confirmations" });
  const get = () => state.workspaces[0]!.resultConfirmations[fixture]!;
  const original = get().round;
  const home = { role: "club_admin" as const, action: "result:confirm", value: original };
  state = command(state, home);
  const dispute = {
    role: "team_manager" as const,
    action: "result:dispute",
    value: original,
    other: "Fictional score discrepancy",
  };
  assert.equal(command(state, { ...dispute, other: " " }), state);
  state = command(state, dispute);
  assert.equal(command(state, {}), state);
  assert.equal(get().away?.status, "disputed");
  const reset = {
    action: "result:reset-confirmations",
    value: original,
    other: "Fictional review complete",
  };
  assert.equal(command(state, { ...reset, role: "team_manager" }), state);
  state = command(state, reset);
  assert.notEqual(get().round, original);
  assert.equal(command(state, home), state);
  assert.equal(get().home, undefined);
  const round = get().round;
  state = command(state, { ...home, value: round });
  state = command(state, { ...home, role: "team_manager", value: round });
  assert.equal(practiceConfirmationsComplete(get()), true);
  state = command(state, {});
  state = command(state, { action: "result:reopen-reason", value: "Fictional correction" });
  assert.equal(demoLeagueTable(state.workspaces[0]!).counted, 0);
  assert.equal(practiceConfirmationsComplete(get()), false);
  assert.equal(command(state, {}), state);
  const reopened = get().round;
  state = command(state, { role: "scorer", action: "undo" });
  assert.notEqual(get().round, reopened);
  state = command(state, { role: "scorer", action: "ball", value: "2" });
  state = command(state, { role: "scorer", action: "next" });
  assert.equal(command(state, { ...home, value: reopened }), state);
  assert.equal(command(state, {}), state);
  const history = demoResultReviewHistory(state.workspaces[0]!, state.journal);
  assert.equal(history.find((row) => row.action === "disputed")?.reason, dispute.other);
  assert.equal(history.find((row) => row.action === "reset")?.reason, reset.other);
  assert.ok(restoreDemo(JSON.stringify(state.journal)));
});

test("existing basic organiser approvals remain compatible with earlier journals", () => {
  const state = command(scored(), {});
  assert.equal(demoLeagueTable(state.workspaces[0]!).counted, 1);
  assert.equal(state.workspaces[0]?.resultConfirmations[fixture], undefined);
  assert.ok(restoreDemo(JSON.stringify(state.journal)));
});
