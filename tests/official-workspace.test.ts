import assert from "node:assert/strict";
import test from "node:test";
import { possiblePersonalClashes, verifyOfficialWorkspace } from "../src/lib/official-workspace.ts";

const panel = {
  umpire: { id: "profile-a", user_id: "account", organisation_id: "club-a" },
  organisation: { id: "club-a" },
};
const otherPanel = {
  umpire: { id: "profile-b", user_id: "account", organisation_id: "league-b" },
  organisation: { id: "league-b" },
};
const appointment = {
  id: "match-a",
  umpire_id: "profile-a",
  organisation_id: "club-a",
  starts_at: "2026-12-15T09:00:00Z",
  status: "accepted",
};
const otherAppointment = {
  id: "match-b",
  umpire_id: "profile-b",
  organisation_id: "league-b",
  starts_at: "2026-12-15T14:00:00Z",
  status: "offered",
};
const day = { user_id: "account", day: "2026-12-15" };
const now = Date.parse("2026-12-14T21:00:00Z");

test("verified personal records may span multiple owned panels", () => {
  assert.doesNotThrow(() => verifyOfficialWorkspace("account", [], [], []));
  assert.doesNotThrow(() =>
    verifyOfficialWorkspace("account", [panel, otherPanel], [appointment, otherAppointment], [day]),
  );
});

test("foreign or duplicate panels, appointments and availability fail closed", () => {
  assert.throws(() => verifyOfficialWorkspace("other", [panel], [], []));
  assert.throws(() => verifyOfficialWorkspace("account", [panel, panel], [], []));
  assert.throws(() => verifyOfficialWorkspace("account", [panel], [otherAppointment], []));
  assert.throws(() => verifyOfficialWorkspace("account", [panel], [appointment, appointment], []));
  assert.throws(() => verifyOfficialWorkspace("account", [panel], [], [day, day]));
  assert.throws(() => verifyOfficialWorkspace("other", [], [], [day]));
  assert.throws(() =>
    verifyOfficialWorkspace("account", [panel], [{ ...appointment, starts_at: "bad" }], []),
  );
});

test("cross-panel accepted and offered starts produce a review-only clash", () => {
  assert.deepEqual(possiblePersonalClashes([otherAppointment, appointment], now), [
    appointment,
    otherAppointment,
  ]);
});

test("past, declined, withdrawn and eight-hour-separated starts do not flag", () => {
  for (const patch of [
    { status: "declined" },
    { status: "withdrawn" },
    { starts_at: "2026-12-15T17:00:00Z" },
    { starts_at: "2026-12-14T19:00:00Z" },
  ]) {
    assert.deepEqual(
      possiblePersonalClashes([appointment, { ...otherAppointment, ...patch }], now),
      [],
    );
  }
  assert.throws(() => possiblePersonalClashes([appointment], NaN));
});
