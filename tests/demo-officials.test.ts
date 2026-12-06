import assert from "node:assert/strict";
import test from "node:test";
import {
  applyDemoCommand,
  createDemoState,
  restoreDemo,
  type DemoState,
  type DemoCommand,
} from "../src/lib/demo-training.ts";
import { demoOfficialWork } from "../src/lib/demo-officials.ts";
import { demoAssessments, officialAssessments } from "../src/lib/demo-assessments.ts";
import { moneyTotals } from "../src/lib/umpires.ts";
import { demoMobilePriority } from "../src/lib/demo-navigation.ts";
import { platformRoles } from "../src/lib/platform.ts";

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
function asOfficial(
  state: DemoState,
  action: string,
  target: string,
  value: unknown,
  officialId = "official-1",
) {
  return act(state, { role: "viewer", officialId, action, target, value: JSON.stringify(value) });
}
const offer = (id: string, starts = "2026-12-09T13:00:00.000Z") => ({
  action: "officials:appoint",
  value: JSON.stringify({
    umpire_id: id,
    title: "Practice appointment",
    starts_at: starts,
    timezone: "Europe/London",
    position: "standing",
    venue: "Practice Oval",
  }),
});
test("official panel additions, expiry checks and availability block invalid appointments", () => {
  let state = createDemoState();
  const add = {
    action: "officials:add",
    value: JSON.stringify({
      display_name: "Another fictional official",
      email: "new@example.invalid",
      grade: "club",
      safeguarding_expires: "2028-12-31",
      pay_basis: "paid",
    }),
  };
  assert.equal(act(state, { ...add, role: "viewer" }), state);
  assert.equal(act(state, offer("official-3")), state);
  state = act(state, add);
  const id = state.workspaces[0]!.officials.umpires.at(-1)!.id;
  state = asOfficial(
    state,
    "officials:days",
    "",
    { days: ["2026-12-09"], status: "unavailable" },
    id,
  );
  assert.equal(act(state, offer(id)), state);
  state = asOfficial(
    state,
    "officials:days",
    "",
    { days: ["2026-12-09"], status: "available" },
    id,
  );
  state = act(state, offer(id));
  assert.equal(state.workspaces[0]!.officials.appointments.length, 2);
  assert.equal(act(state, offer(id, "2026-12-09T16:00:00.000Z")), state);
  assert.equal(state.workspaces[1]!.officials.umpires.length, 3);
  const appt = state.workspaces[0]!.officials.appointments.at(-1)!;
  assert.equal(appt.fee_minor, 4500);
  assert.equal(asOfficial(state, "officials:reply", appt.id, { accept: true, note: "" }), state);
  state = asOfficial(state, "officials:reply", appt.id, { accept: true, note: "" }, id);
  assert.equal(state.workspaces[0]!.officials.appointments.at(-1)?.status, "accepted");
  assert.equal(demoOfficialWork(state.workspaces[0]!, "official-1")?.appointments.length, 1);
  assert.equal(demoOfficialWork(state.workspaces[0]!, id)?.appointments.length, 1);
  assert.equal(
    act(state, {
      role: "viewer",
      officialId: id,
      action: "player",
      target: "team-1",
      value: "Forbidden",
    }),
    state,
  );
  assert.equal(
    act(state, { role: "owner", officialId: id, action: "officials:rules", value: "{}" }),
    state,
  );
  assert.deepEqual(
    restoreDemo(JSON.stringify(state.journal))?.workspaces[0]?.officials,
    state.workspaces[0]?.officials,
  );
});

test("official responds, submits a report and claim, club signs off, treasurer settles and assesses", () => {
  let state = createDemoState();
  const id = "official-seed-offer";
  const status = () => state.workspaces[0]!.officials.appointments[0]!;
  const complete = {
    action: "officials:status",
    target: id,
    value: JSON.stringify({ status: "completed" }),
  };
  state = asOfficial(state, "officials:reply", id, { accept: true, note: "" });
  assert.equal(status().status, "accepted");
  assert.equal(act(state, complete), state);
  assert.equal(
    asOfficial(state, "officials:claim", id, { km: 20, amount: 900, note: "Fictional travel" }),
    state,
  );
  state = act(state, {
    action: "officials:logistics",
    value: JSON.stringify({
      ids: [id],
      patch: { venue: "Practice pavilion", meet_point: "Gate A" },
    }),
  });
  assert.equal(status().venue, "Practice pavilion");
  assert.equal(act(state, { action: "officials:clock", value: "2026-12-01T00:00:00.000Z" }), state);
  state = act(state, { action: "officials:clock", value: "2026-12-08T18:00:00.000Z" });
  const report = {
    decisions: [{ kind: "lbw", given: true, over: "4.2" }],
    incidents: null,
    pitch_comment: "Practice notes",
    conduct_concern: false,
    submit: false,
    reportId: null,
  };
  assert.equal(asOfficial(state, "officials:report", id, report, "official-2"), state);
  state = asOfficial(state, "officials:report", id, report);
  const draft = state.workspaces[0]!.officials.reports[0]!;
  assert.equal(draft.submitted_at, null);
  state = asOfficial(state, "officials:report", id, {
    ...report,
    submit: true,
    reportId: draft.id,
  });
  assert.ok(state.workspaces[0]!.officials.reports[0]?.submitted_at);
  assert.equal(asOfficial(state, "officials:report", id, { ...report, reportId: draft.id }), state);
  state = asOfficial(state, "officials:claim", id, {
    km: 20,
    amount: 900,
    note: "Fictional travel",
  });
  assert.equal(status().payment_status, "not_due");
  state = act(state, complete);
  assert.equal(status().payment_status, "due");
  const pay = (status: string, reference = "") => ({
    role: "treasurer" as const,
    action: "officials:pay",
    target: id,
    value: JSON.stringify({ status, reference }),
  });
  assert.equal(act(state, pay("paid", "PRACTICE-1")), state);
  state = act(state, pay("approved"));
  assert.equal(asOfficial(state, "officials:claim", id, { km: 30, amount: 1000, note: "" }), state);
  assert.equal(act(state, pay("paid")), state);
  state = act(state, pay("paid", "PRACTICE-1"));
  assert.equal(status().payment_status, "paid");
  assert.equal(moneyTotals([status()])["GBP"]?.paid, 5400);
  const assess = {
    action: "officials:assess",
    target: "official-1",
    value: JSON.stringify({
      appointment_id: id,
      scores: { decisions: 4, laws: 5 },
      notes: "Fictional observation",
      recommended_grade: null,
    }),
  };
  assert.equal(act(state, { ...assess, role: "treasurer" }), state);
  state = act(state, assess);
  assert.equal(state.workspaces[0]!.officials.assessments[0]?.overall, 90);
  const evidence = officialAssessments(state.workspaces[0]!, "official-1", state.journal);
  assert.ok(evidence.find((row) => row.id === "official-report")?.complete);
  assert.ok(evidence.find((row) => row.id === "official-claim")?.complete);
  assert.ok(
    demoAssessments(state.workspaces[0]!, "treasurer", state.journal, "2026-12-08").find(
      (row) => row.id === "official-settlement",
    )?.complete,
  );
  assert.deepEqual(
    restoreDemo(JSON.stringify(state.journal))?.workspaces[0]?.officials,
    state.workspaces[0]?.officials,
  );
});
test("mobile shortcuts remain unique and bounded for every production role", () => {
  for (const role of platformRoles) {
    const items = demoMobilePriority(role);
    assert.equal(new Set(items).size, 4);
    assert.equal(items[0], "overview");
    assert.ok(items.includes("training"));
  }
});
