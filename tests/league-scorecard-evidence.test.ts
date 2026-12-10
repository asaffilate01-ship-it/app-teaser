import assert from "node:assert/strict";
import test from "node:test";
import {
  leagueScorecardLimit,
  leagueScorecardPlan,
  loadLeagueScorecards,
} from "../src/lib/league-scorecard-evidence.ts";

test("season scorecard coverage reports the cap and includes revisions in the scope", () => {
  const rows = Array.from({ length: 135 }, (_, i) => ({
    id: String(i).padStart(3, "0"),
    status: "completed",
    updatedAt: "2026-12-09T12:00:00Z",
  }));
  const plan = leagueScorecardPlan([...rows, { ...rows[0]!, status: "scheduled" }]);
  assert.equal(plan.total, 135);
  assert.equal(plan.omitted, 135 - leagueScorecardLimit);
  assert.equal(JSON.parse(plan.key).length, leagueScorecardLimit);
  assert.equal(leagueScorecardPlan([...rows].reverse()).key, plan.key);
  assert.notEqual(
    leagueScorecardPlan([{ ...rows[0]!, updatedAt: "2026-12-10T12:00:00Z" }, ...rows.slice(1)]).key,
    plan.key,
  );
});

test("scorecard failures are explicit and concurrent loads are bounded", async () => {
  let inFlight = 0;
  let peak = 0;
  const result = await loadLeagueScorecards(
    Array.from({ length: 15 }, (_, i) => String(i)),
    async (id) => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await Promise.resolve();
      inFlight--;
      if (id === "4") throw new Error("Unavailable");
      return id;
    },
    () => true,
  );
  assert.equal(peak, 6);
  assert.equal(result.failed, 1);
  assert.equal(result.loaded.length, 14);
});

test("cancelled scopes do not dispatch subsequent batches", async () => {
  let active = true;
  let calls = 0;
  const result = await loadLeagueScorecards(
    Array.from({ length: 15 }, (_, i) => String(i)),
    async (id) => {
      calls++;
      active = false;
      return id;
    },
    () => active,
  );
  assert.equal(calls, 6);
  assert.deepEqual(result.loaded, []);
});
