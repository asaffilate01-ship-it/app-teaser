import assert from "node:assert/strict";
import test from "node:test";
import {
  domainLiveProblem,
  domainPatchMatches,
  filterStaffDomains,
  staffDomainSummary,
  verifyStaffDomainRows,
  type StaffDomainSummaryRow,
} from "../src/lib/staff-domain-operations.ts";

const row: StaffDomainSummaryRow = {
  id: "domain-a",
  hostname: "riverside.example",
  organisation_name: "Riverside Cricket Club",
  kind: "own",
  status: "requested",
  plan_allowed: true,
  site_published: true,
};

test("staff domain review includes new requests and recorded live inconsistencies", () => {
  const rows = [
    row,
    { ...row, id: "setup", status: "setting_up" },
    { ...row, id: "live", status: "live" },
    { ...row, id: "blocked", status: "live", plan_allowed: false },
    { ...row, id: "paused", status: "paused" },
  ];
  assert.deepEqual(staffDomainSummary(rows), { loaded: 5, review: 3, live: 2, blocked: 1 });
  assert.deepEqual(
    filterStaffDomains(rows, "riverside cricket", "review").map((item) => item.id),
    ["domain-a", "setup", "blocked"],
  );
  assert.equal(filterStaffDomains(rows, "", "paused").length, 1);
  assert.equal(filterStaffDomains(rows, "unknown", "all").length, 0);
});

test("marking a domain live requires recorded plan and publication prerequisites", () => {
  assert.equal(domainLiveProblem(row), null);
  assert.ok(domainLiveProblem({ ...row, plan_allowed: false }));
  assert.ok(domainLiveProblem({ ...row, site_published: false }));
});

test("a domain update is confirmed only when the refreshed record matches the requested patch", () => {
  const patch = {
    status: "setting_up",
    aTarget: "192.0.2.1",
    records: "TXT _verify token",
    note: "",
  } as const;
  const updated = {
    id: row.id,
    status: patch.status,
    dns_a_target: patch.aTarget,
    dns_txt_value: patch.records,
    staff_note: null,
  };
  assert.equal(domainPatchMatches(updated, row.id, patch), true);
  assert.equal(domainPatchMatches(updated, "other", patch), false);
  assert.equal(domainPatchMatches({ ...updated, status: "requested" }, row.id, patch), false);
  assert.equal(domainPatchMatches({ ...updated, dns_txt_value: "" }, row.id, patch), false);
});

test("domain reads distinguish empty, invalid and duplicate records", () => {
  assert.deepEqual(verifyStaffDomainRows([]), []);
  assert.deepEqual(verifyStaffDomainRows([row]), [row]);
  assert.throws(() => verifyStaffDomainRows(null));
  assert.throws(() => verifyStaffDomainRows([row, row]));
  assert.throws(() => verifyStaffDomainRows([{ ...row, status: "unknown" }]));
});
