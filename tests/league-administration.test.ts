import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmedRecordId,
  filterPointAdjustments,
  pointsAdjustmentInput,
} from "../src/lib/league-administration.ts";

test("points changes require an eligible team, half-point increment and reason", () => {
  assert.deepEqual(pointsAdjustmentInput("team", "-1.5", " Late report ", ["team"]), {
    teamId: "team",
    points: -1.5,
    reason: "Late report",
  });
  for (const value of ["0", "0.1", "101", "1e1", "0x10", "", "Infinity"])
    assert.equal(pointsAdjustmentInput("team", value, "Late report", ["team"]), null);
  assert.equal(pointsAdjustmentInput("other", "1", "Late report", ["team"]), null);
  assert.equal(pointsAdjustmentInput("team", "1", "ok", ["team"]), null);
});

test("review filters do not modify existing competition adjustments", () => {
  const rows = [
    { team_id: "a", reason: "Late report" },
    { team_id: "b", reason: "Late report" },
    { team_id: "a", reason: "Appeal upheld" },
  ];
  assert.deepEqual(filterPointAdjustments(rows, "a", "late report"), [rows[0]]);
  assert.equal(rows.length, 3);
});

test("zero-row or wrong-record updates cannot be reported as confirmed", () => {
  assert.equal(confirmedRecordId("club", "club"), true);
  assert.equal(confirmedRecordId("club", null), false);
  assert.equal(confirmedRecordId("club", "different"), false);
});
