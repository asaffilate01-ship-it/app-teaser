import assert from "node:assert/strict";
import test from "node:test";
import {
  filterVolunteerRoster,
  validVolunteerJob,
  volunteerRoster,
  type VolunteerJob,
} from "../src/lib/volunteer-roster.ts";

const now = Date.parse("2026-12-09T12:00:00Z");
const job: VolunteerJob = {
  id: "a",
  title: "Ground preparation",
  starts_at: "2026-12-09T14:00:00Z",
  places: 2,
  notes: "Private note",
  cancelled_at: null,
};

test("volunteer roster excludes cancelled, invalid and elapsed jobs", () => {
  const rows = volunteerRoster(
    [
      job,
      { ...job, id: "old", starts_at: "2026-12-09T05:59:00Z" },
      { ...job, id: "cancelled", cancelled_at: "2026-12-09T10:00:00Z" },
      { ...job, id: "invalid", starts_at: "invalid" },
    ],
    [],
    "me",
    now,
  );
  assert.deepEqual(
    rows.map((row) => row.job.id),
    ["a"],
  );
  assert.equal(rows[0]?.remaining, 2);
});

test("volunteer filters use loaded jobs and recorded capacity, not private notes", () => {
  const rows = volunteerRoster(
    [job, { ...job, id: "b", title: "Teas", places: 1 }],
    [{ id: "signup", job_id: "b", user_id: "me" }],
    "me",
    now,
  );
  assert.deepEqual(
    filterVolunteerRoster(rows, "mine", "").map((row) => row.job.id),
    ["b"],
  );
  assert.deepEqual(
    filterVolunteerRoster(rows, "needed", "ground").map((row) => row.job.id),
    ["a"],
  );
  assert.equal(filterVolunteerRoster(rows, "all", "private note").length, 0);
});

test("new volunteer jobs reject fractional capacity or invalid dates", () => {
  assert.equal(validVolunteerJob(job), true);
  assert.equal(validVolunteerJob({ ...job, places: 1.5 }), false);
  assert.equal(validVolunteerJob({ ...job, places: 51 }), false);
  assert.equal(validVolunteerJob({ ...job, starts_at: "invalid" }), false);
});
