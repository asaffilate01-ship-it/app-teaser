import assert from "node:assert/strict";
import test from "node:test";
import { currentInnings, summarizeInnings } from "../src/lib/cricket.ts";
import { platformRoles } from "../src/lib/platform.ts";
import { demoAssessments } from "../src/lib/demo-assessments.ts";
import {
  applyDemoCommand,
  createDemoState,
  demoStepAllowed,
  demoSteps,
  demoLeagueTable,
  demoResultReviewHistory,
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

test("added players are used in new practice matches without rewriting an existing scorecard", () => {
  let state = createDemoState();
  assert.equal(
    command(state, { role: "viewer", action: "player", target: "team-1", value: "New player" }),
    state,
  );
  state = command(state, {
    role: "coach",
    action: "player",
    target: "team-1",
    value: "New player",
  });
  state = command(state, { role: "scorer", action: "start", target: "fixture-1" });
  const original = state.workspaces[0]!.matches["fixture-1"]!;
  assert.equal(original.teams[0].players.length, 7);
  assert.ok(original.teams[0].players.some((player) => player.name === "New player"));
  state = command(state, {
    role: "coach",
    action: "player",
    target: "team-1",
    value: "Later player",
  });
  assert.equal(state.workspaces[0]!.teams[0]!.players.length, 8);
  assert.equal(state.workspaces[0]!.matches["fixture-1"], original);
  assert.equal(
    restoreDemo(JSON.stringify(state.journal))?.workspaces[0]?.teams[0]?.players.length,
    8,
  );
});

test("actual completed scoring results count only after organiser review and reopen removes them", () => {
  let state = createDemoState();
  const score = (action: string, value = "") => {
    state = command(state, { role: "scorer", action, target: "fixture-1", value });
  };
  score("start");
  assert.equal(command(state, { action: "result:review", target: "fixture-1" }), state);
  for (let i = 0; i < 12; i++) score("ball", "0");
  score("next");
  score("ball", "1");
  score("next");
  assert.equal(state.workspaces[0]?.matches["fixture-1"]?.status, "completed");
  assert.equal(demoLeagueTable(state.workspaces[0]!).counted, 0);
  assert.equal(
    command(state, { role: "scorer", action: "result:review", target: "fixture-1" }),
    state,
  );
  state = command(state, { role: "league_admin", action: "result:review", target: "fixture-1" });
  const table = demoLeagueTable(state.workspaces[0]!);
  assert.equal(table.counted, 1);
  assert.equal(table.rows[0]?.teamId, "team-2");
  assert.equal(table.rows[0]?.points, 2);
  const reviewed = state;
  score("undo");
  assert.equal(state, reviewed);
  const restored = restoreDemo(JSON.stringify(state.journal));
  assert.ok(restored);
  assert.equal(demoLeagueTable(restored!.workspaces[0]!).counted, 1);
  state = command(state, { role: "league_admin", action: "result:reopen", target: "fixture-1" });
  assert.equal(demoLeagueTable(state.workspaces[0]!).counted, 0);
  score("undo");
  assert.equal(state.workspaces[0]?.matches["fixture-1"]?.status, "live");
});

test("reasoned result corrections are scoped, replayable and assessed after reapproval", () => {
  let state = createDemoState();
  const fixture = "fixture-1";
  const score = (action: string, value = "") => {
    state = command(state, { role: "scorer", action, target: fixture, value });
  };
  score("start");
  for (let i = 0; i < 12; i++) score("ball", "0");
  score("next");
  score("ball", "1");
  score("next");
  const approve = { role: "league_admin" as const, action: "result:review", target: fixture };
  state = command(state, approve);
  const reopen = {
    ...approve,
    action: "result:reopen-reason",
    value: "Check the final delivery",
  };
  assert.equal(command(state, { ...reopen, value: "  " }), state);
  assert.equal(command(state, { ...reopen, value: "x".repeat(161) }), state);
  assert.equal(command(state, { ...reopen, role: "scorer" }), state);
  assert.equal(command(state, { ...reopen, workspaceId: "demo-2" }), state);
  state = command(state, reopen);
  assert.equal(demoLeagueTable(state.workspaces[0]!).counted, 0);
  assert.equal(command(state, reopen), state);
  const assessment = () =>
    demoAssessments(state.workspaces[0]!, "league_admin", state.journal, "2026-12-06").find(
      (row) => row.id === "correct-result",
    )?.complete;
  assert.equal(assessment(), false);
  score("undo");
  score("ball", "2");
  score("next");
  state = command(state, approve);
  assert.equal(demoLeagueTable(state.workspaces[0]!).counted, 1);
  assert.equal(assessment(), true);
  const history = demoResultReviewHistory(state.workspaces[0]!, state.journal);
  assert.deepEqual(
    history.map((row) => [row.action, row.role, row.reason]),
    [
      ["approved", "league_admin", null],
      ["reopened", "league_admin", "Check the final delivery"],
      ["approved", "league_admin", null],
    ],
  );
  assert.deepEqual(demoResultReviewHistory(state.workspaces[1]!, state.journal), []);
  const restored = restoreDemo(JSON.stringify(state.journal));
  assert.ok(restored);
  assert.deepEqual(demoResultReviewHistory(restored!.workspaces[0]!, restored!.journal), history);
  state = command(state, reopen);
  assert.equal(assessment(), false);
});

test("non-match points deductions and reversals are scoped, bounded and replayable", () => {
  let state = createDemoState();
  const deduction = {
    role: "league_admin" as const,
    action: "competition:deduct",
    target: "team-1",
    value: "2",
    other: "Fictional late registration",
  };
  assert.equal(command(state, { ...deduction, role: "club_admin" }), state);
  assert.equal(command(state, { ...deduction, target: "unknown" }), state);
  for (const value of ["0", "-2", "1.5", "21", "NaN", " 2"]) {
    assert.equal(command(state, { ...deduction, value }), state);
  }
  assert.equal(command(state, { ...deduction, other: " " }), state);
  state = command(state, deduction);
  const original = state.workspaces[0]!.pointAdjustments[0]!;
  const points = () =>
    demoLeagueTable(state.workspaces[0]!).rows.find((row) => row.teamId === "team-1");
  assert.equal(points()?.points, -2);
  assert.equal(points()?.pointsAdjustment, -2);
  assert.equal(points()?.played, 0);
  assert.equal(state.workspaces[1]!.pointAdjustments.length, 0);
  const reverse = {
    role: "league_admin" as const,
    action: "competition:reverse",
    target: original.id,
    other: "Fictional appeal accepted",
  };
  assert.equal(command(state, { ...reverse, workspaceId: "demo-2" }), state);
  assert.equal(command(state, { ...reverse, role: "viewer" }), state);
  const assessment = () =>
    demoAssessments(state.workspaces[0]!, "league_admin", state.journal, "2026-12-07").find(
      (row) => row.id === "competition-points",
    )?.complete;
  assert.equal(assessment(), false);
  state = command(state, reverse);
  assert.equal(points()?.points, 0);
  assert.equal(points()?.pointsAdjustment, 0);
  assert.equal(assessment(), true);
  assert.equal(command(state, reverse), state);
  assert.equal(
    command(state, { ...reverse, target: state.workspaces[0]!.pointAdjustments[1]!.id }),
    state,
  );
  const restored = restoreDemo(JSON.stringify(state.journal));
  assert.deepEqual(
    restored?.workspaces[0]?.pointAdjustments,
    state.workspaces[0]?.pointAdjustments,
  );
  assert.deepEqual(
    demoLeagueTable(restored!.workspaces[0]!),
    demoLeagueTable(state.workspaces[0]!),
  );
});

test("practice NRR uses entitled balls for early all-out and actual balls for a winning chase", () => {
  let state = createDemoState();
  const score = (action: string, value = "") => {
    state = command(state, { role: "scorer", action, target: "fixture-1", value });
  };
  score("start");
  score("ball", "4");
  for (let i = 0; i < 5; i++) score("ball", "wicket");
  assert.equal(state.workspaces[0]?.matches["fixture-1"]?.status, "innings-break");
  score("next");
  score("ball", "wide");
  score("ball", "4");
  score("next");
  assert.equal(state.workspaces[0]?.matches["fixture-1"]?.status, "completed");
  assert.equal(demoLeagueTable(state.workspaces[0]!).nrrCounted, 0);
  state = command(state, { role: "league_admin", action: "result:review", target: "fixture-1" });
  const table = demoLeagueTable(state.workspaces[0]!);
  const home = table.rows.find((row) => row.teamId === "team-1");
  const away = table.rows.find((row) => row.teamId === "team-2");
  assert.equal(table.nrrCounted, 1);
  assert.equal(home?.runsFor, 4);
  assert.equal(home?.ballsFaced, 12);
  assert.equal(away?.runsFor, 5);
  assert.equal(away?.ballsFaced, 1);
  assert.equal(home?.netRunRate, -28);
  assert.equal(away?.netRunRate, 28);
  const replayed = restoreDemo(JSON.stringify(state.journal));
  assert.deepEqual(demoLeagueTable(replayed!.workspaces[0]!), table);
  state = command(state, { role: "league_admin", action: "result:reopen", target: "fixture-1" });
  assert.equal(demoLeagueTable(state.workspaces[0]!).nrrCounted, 0);
});

test("a successful chase before a legal ball counts for points but not undefined NRR", () => {
  let state = createDemoState();
  const score = (action: string, value = "") => {
    state = command(state, { role: "scorer", action, target: "fixture-1", value });
  };
  score("start");
  for (let i = 0; i < 12; i++) score("ball", "0");
  score("next");
  score("ball", "wide");
  score("next");
  state = command(state, { role: "league_admin", action: "result:review", target: "fixture-1" });
  const table = demoLeagueTable(state.workspaces[0]!);
  assert.equal(table.counted, 1);
  assert.equal(table.nrrCounted, 0);
  assert.equal(table.rows[0]?.teamId, "team-2");
  assert.equal(table.rows[0]?.points, 2);
  assert.ok(table.rows.every((row) => row.ballsFaced === 0 && row.ballsBowled === 0));
});
