import assert from "node:assert/strict";
import test from "node:test";
import { practiceCalendarAnchor, practiceScopeCurrent } from "../src/lib/practice-calendar.ts";

test("undated practice fixtures keep the same calendar time across role switches", () => {
  const morning = Date.parse("2026-12-09T08:00:00Z");
  const afternoon = Date.parse("2026-12-09T16:00:00Z");
  assert.equal(practiceCalendarAnchor(morning), practiceCalendarAnchor(afternoon));
  assert.equal(
    practiceCalendarAnchor(morning),
    Date.parse("2026-12-09T10:00:00Z"),
  );
  assert.equal(
    practiceCalendarAnchor(afternoon + 86_400_000) - practiceCalendarAnchor(afternoon),
    86_400_000,
  );
  assert.throws(() => practiceCalendarAnchor(NaN));
});

test("an old practice role or journal cannot submit a command", () => {
  const state = {};
  assert.equal(practiceScopeCurrent(state, state, 1, 1), true);
  assert.equal(practiceScopeCurrent(state, state, 2, 1), false);
  assert.equal(practiceScopeCurrent({}, state, 1, 1), false);
  assert.equal(practiceScopeCurrent(null, state, 1, 1), false);
});
