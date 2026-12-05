import assert from "node:assert/strict";
import test from "node:test";
import { academyOverview } from "../src/lib/academy-dashboard.ts";
import { visibleDemoCoaching } from "../src/lib/demo-coaching.ts";
import { demoConsentFor } from "../src/lib/demo-consent.ts";
import { demoAssessments } from "../src/lib/demo-assessments.ts";
import { projectDemoOffice } from "../src/lib/demo-matchday.ts";
import { recordedAttendance } from "../src/lib/training-workspace.ts";
import { attendanceRate, fitnessProgress } from "../src/lib/training.ts";
import {
  applyDemoCommand,
  createDemoState,
  restoreDemo,
  type DemoCommand,
  type DemoState,
} from "../src/lib/demo-training.ts";

const day = "2026-12-05";
const stamp = day + "T10:00:00.000Z";
const player = "team-1-player-1";
const child = "team-2-player-1";
function act(state: DemoState, input: Partial<DemoCommand>) {
  return applyDemoCommand(state, {
    workspaceId: "demo-1",
    role: "coach",
    action: "",
    target: "",
    value: "",
    other: "",
    ...input,
  });
}
function complete(state: DemoState, task: string, role: DemoCommand["role"] = "coach") {
  return demoAssessments(state.workspaces[0]!, role, state.journal, day).find(
    (item) => item.id === task,
  )?.complete;
}
const session = {
  action: "coaching:session",
  value: JSON.stringify([
    "Practice clinic",
    stamp,
    "team-1",
    "Nets",
    "Batting",
    ["warm-up", "throwdowns-front"],
  ]),
};

test("real drill plan and complete eligible attendance register drive training evidence", () => {
  let state = createDemoState();
  assert.equal(act(state, { ...session, role: "player" }), state);
  assert.equal(
    act(state, {
      ...session,
      value: JSON.stringify(["Practice", stamp, "foreign", null, null, []]),
    }),
    state,
  );
  state = act(state, session);
  const row = state.workspaces[0]!.coaching.sessions.at(-1)!;
  assert.equal(
    row.plan.reduce((sum, drill) => sum + drill.minutes, 0),
    25,
  );
  const mark = { action: "coaching:mark", target: row.id, value: player, other: "present" };
  assert.equal(act(state, { ...mark, value: child }), state);
  assert.equal(act(state, { ...mark, role: "viewer" }), state);
  state = act(state, mark);
  assert.equal(complete(state, "coaching-session"), false);
  for (const other of state.workspaces[0]!.teams[0]!.players.slice(1)) {
    state = act(state, { ...mark, value: other.id, other: "excused" });
  }
  assert.equal(complete(state, "coaching-session"), true);
  const member = visibleDemoCoaching(state.workspaces[0]!, "player");
  assert.ok(member.sessions.some((item) => item.id === row.id));
  assert.ok(member.attendance.every((item) => item.player_id === player));
  assert.equal(
    attendanceRate(
      recordedAttendance(member.attendance, member.sessions, Date.parse(stamp) + 3600000),
    ),
    100,
  );
  assert.ok(
    !visibleDemoCoaching(state.workspaces[0]!, "viewer").sessions.some(
      (item) => item.id === row.id,
    ),
  );
  state = act(state, { action: "coaching:cancel", target: row.id, value: stamp });
  assert.equal(complete(state, "coaching-session"), false);
  assert.equal(act(state, mark), state);
  assert.deepEqual(
    restoreDemo(JSON.stringify(state.journal))?.workspaces[0]?.coaching,
    state.workspaces[0]?.coaching,
  );
});

test("development goal, feedback and fitness records are scoped to the same fictional player", () => {
  let state = createDemoState();
  assert.equal(
    act(state, { role: "player", action: "coaching:goal", target: child, value: "Wrong player" }),
    state,
  );
  state = act(state, {
    action: "coaching:goal",
    target: player,
    value: "Improve footwork",
    other: "2027-01-01",
  });
  const goal = state.workspaces[0]!.coaching.goals[0]!;
  state = act(state, { action: "coaching:progress", target: goal.id, value: "70", other: player });
  assert.equal(complete(state, "development"), false);
  state = act(state, {
    action: "coaching:feedback",
    target: player,
    value: "Fictional coaching review",
    other: "coach",
  });
  assert.equal(
    act(state, {
      role: "player",
      action: "coaching:feedback",
      target: player,
      value: "Not a coach",
      other: "coach",
    }),
    state,
  );
  state = act(state, {
    action: "coaching:fitness",
    target: player,
    value: "4.5",
    other: JSON.stringify(["sprint_20m", "2026-12-01"]),
  });
  state = act(state, {
    action: "coaching:fitness",
    target: player,
    value: "4.2",
    other: JSON.stringify(["sprint_20m", day]),
  });
  assert.equal(complete(state, "development"), true);
  const visible = visibleDemoCoaching(state.workspaces[0]!, "player");
  assert.equal(visible.goals[0]?.progress, 70);
  assert.equal(fitnessProgress(visible.fitness, "sprint_20m").improved, true);
  assert.equal(visibleDemoCoaching(state.workspaces[0]!, "viewer").goals.length, 0);
  assert.equal(state.workspaces[1]!.coaching.goals.length, 0);
  assert.deepEqual(
    restoreDemo(JSON.stringify(state.journal))?.workspaces[0]?.coaching,
    state.workspaces[0]?.coaching,
  );
});

test("consent revisions are role-gated, close prior history and update academy readiness", () => {
  let state = createDemoState();
  const command = {
    action: "consent:record",
    target: child,
    value: '["granted","granted","pending","denied"]',
    other: stamp,
  };
  assert.equal(act(state, command), state);
  assert.equal(
    act(state, {
      ...command,
      role: "safeguarding_officer",
      value: '["granted","granted","pending","granted"]',
    }),
    state,
  );
  const overview = () =>
    academyOverview(projectDemoOffice(state.workspaces[0]!, "coach", Date.parse(stamp)).club);
  assert.equal(overview().coachingConsentsToReview, 1);
  state = act(state, { ...command, role: "safeguarding_officer" });
  assert.equal(overview().coachingConsentsToReview, 0);
  assert.equal(complete(state, "consent-decision", "safeguarding_officer"), false);
  state = act(state, {
    ...command,
    role: "safeguarding_officer",
    value: '["withdrawn","withdrawn","denied","denied"]',
    other: day + "T11:00:00.000Z",
  });
  assert.equal(demoConsentFor(state.workspaces[0]!, child)?.recording, "withdrawn");
  assert.ok(state.workspaces[0]!.consents[0]?.validUntil);
  assert.equal(overview().coachingConsentsToReview, 1);
  assert.equal(complete(state, "consent-decision", "safeguarding_officer"), true);
  assert.equal(state.workspaces[1]!.consents.length, 0);
  assert.deepEqual(
    restoreDemo(JSON.stringify(state.journal))?.workspaces[0]?.consents,
    state.workspaces[0]?.consents,
  );
});
