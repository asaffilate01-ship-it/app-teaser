import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmedEventPlan,
  eventLocalInput,
  eventPlanIssue,
  sameEventInstant,
} from "../src/lib/club-event-plan.ts";

const plan = {
  starts_at: "2027-01-02T12:00:00Z",
  ends_at: "2027-01-02T16:00:00Z",
  reply_by: "2027-01-01T12:00:00Z",
  title: "First XI",
  location: "Club ground",
  notes: "Bring whites and packed lunch.",
};

test("event plans reject invalid dates, blank titles and impossible times", () => {
  assert.equal(eventPlanIssue(plan), null);
  assert.notEqual(eventPlanIssue({ ...plan, starts_at: "invalid" }), null);
  assert.notEqual(eventPlanIssue({ ...plan, ends_at: plan.starts_at }), null);
  assert.notEqual(eventPlanIssue({ ...plan, reply_by: plan.ends_at }), null);
  assert.notEqual(eventPlanIssue({ ...plan, title: " " }), null);
  assert.equal(eventPlanIssue({ ...plan, ends_at: null, reply_by: null }), null);
});

test("event local inputs preserve the displayed wall clock and reject invalid dates", () => {
  const local = new Date(2027, 0, 2, 14, 30);
  assert.equal(eventLocalInput(local.toISOString()), "2027-01-02T14:30");
  assert.equal(eventLocalInput(null), "");
  assert.equal(eventLocalInput("invalid"), "");
});

test("event update receipts must match club, identity and every requested field", () => {
  const row = { ...plan, id: "event", organisation_id: "club" };
  assert.equal(confirmedEventPlan(row, "club", plan, "event"), true);
  assert.equal(confirmedEventPlan(null, "club", plan), false);
  assert.equal(confirmedEventPlan(row, "other", plan), false);
  assert.equal(confirmedEventPlan(row, "club", plan, "other"), false);
  assert.equal(confirmedEventPlan({ ...row, notes: null }, "club", plan), false);
  assert.equal(confirmedEventPlan({ ...row, ends_at: null }, "club", plan), false);
});

test("receipts allow equivalent timezone representations but not invalid timestamps", () => {
  assert.equal(sameEventInstant(plan.starts_at, "2027-01-02T17:00:00+05:00"), true);
  assert.equal(sameEventInstant(null, null), true);
  assert.equal(sameEventInstant("invalid", "invalid"), false);
  assert.equal(sameEventInstant(plan.starts_at, null), false);
});
