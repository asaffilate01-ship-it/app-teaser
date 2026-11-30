import assert from "node:assert/strict";
import test from "node:test";
import type { ClubPlanRow } from "../src/lib/promo-desk-cloud";
import {
  confirmedStaffPlan,
  filterStaffOrganisations,
  readStaffPlanRows,
  staffPlanChange,
  staffPlanOverview,
} from "../src/lib/staff-organisation-control.ts";

const row = (id: string, patch: Partial<ClubPlanRow> = {}): ClubPlanRow => ({
  organisation_id: id,
  organisation_name: "Riverside Club",
  kind: "club",
  plan: "starter",
  status: "active",
  video_addon: false,
  ...patch,
});

test("staff organisation register combines name, type and plan filters", () => {
  const rows = [
    row("a"),
    row("b", { plan: "club" }),
    row("c", { organisation_name: "North League", kind: "league", plan: "league" }),
  ];
  assert.deepEqual(
    filterStaffOrganisations(rows, " RIVERSIDE ", "club", "club").map(
      (item) => item.organisation_id,
    ),
    ["b"],
  );
  assert.equal(filterStaffOrganisations(rows, "", "all", "league").length, 1);
  assert.equal(filterStaffOrganisations(rows, "missing", "all", "all").length, 0);
});

test("plan allocation counts do not count starter video as a valid add-on", () => {
  assert.deepEqual(
    staffPlanOverview([
      row("a", { video_addon: true }),
      row("b", { plan: "club", video_addon: true }),
      row("c", { plan: "league" }),
    ]),
    { organisations: 3, starter: 1, club: 1, league: 1, video: 1 },
  );
});

test("downgrading to starter removes the incompatible video add-on", () => {
  assert.deepEqual(staffPlanChange("starter", true), { plan: "starter", video: false });
  assert.deepEqual(staffPlanChange("league", true), { plan: "league", video: true });
  assert.deepEqual(staffPlanChange("club", false), { plan: "club", video: false });
});

test("staff plan register rejects missing, duplicate and malformed records", () => {
  assert.deepEqual(readStaffPlanRows([]), []);
  assert.deepEqual(readStaffPlanRows([row("a")]), [row("a")]);
  for (const value of [
    null,
    {},
    [row("a"), row("a")],
    [{ ...row("a"), plan: "unknown" }],
    [{ ...row("a"), video_addon: "false" }],
    [{ ...row("a"), organisation_id: "" }],
  ]) {
    assert.throws(() => readStaffPlanRows(value));
  }
});

test("plan updates are confirmed only by the exact refreshed organisation allocation", () => {
  const rows = [row("a"), row("b", { plan: "league", video_addon: true })];
  assert.equal(confirmedStaffPlan(rows, "b", { plan: "league", video: true }), true);
  assert.equal(confirmedStaffPlan(rows, "a", { plan: "league", video: true }), false);
  assert.equal(confirmedStaffPlan(rows, "b", { plan: "league", video: false }), false);
  assert.equal(confirmedStaffPlan(rows, "missing", { plan: "starter", video: false }), false);
});
