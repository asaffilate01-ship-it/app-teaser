import assert from "node:assert/strict";
import test from "node:test";
import {
  appendDashboardGroup,
  collectDashboardPages,
  collectDashboardRows,
  collectVerifiedDashboardPages,
  dashboardIdBatchSize,
  dashboardMaxPages,
  dashboardPageSize,
  requireDashboardCount,
} from "../src/lib/dashboard-load.ts";

test("empty workspace relations issue no requests", async () => {
  const result = await collectDashboardRows([], async () => {
    throw new Error("Unexpected query");
  });
  assert.deepEqual(result, []);
});

test("scoped loading deduplicates IDs, bounds filter size and retrieves every page", async () => {
  const ids = Array.from({ length: dashboardIdBatchSize + 1 }, (_, i) => `id-${i}`);
  const calls: Array<{ ids: string[]; from: number; to: number }> = [];
  const result = await collectDashboardRows([...ids, ids[0]!, ""], async (batch, from, to) => {
    calls.push({ ids: batch, from, to });
    const size = batch.length === dashboardIdBatchSize ? dashboardPageSize + 2 : 1;
    return Array.from({ length: size }, (_, i) => `${batch[0]}:${i}`).slice(from, to + 1);
  });
  assert.equal(result.length, dashboardPageSize + 3);
  assert.deepEqual(
    calls.map((call) => [call.ids.length, call.from, call.to]),
    [
      [dashboardIdBatchSize, 0, dashboardPageSize - 1],
      [dashboardIdBatchSize, dashboardPageSize, 2 * dashboardPageSize - 1],
      [1, 0, dashboardPageSize - 1],
    ],
  );
});

test("relation fetch failures are not silently treated as empty results", async () => {
  await assert.rejects(
    collectDashboardRows(["team"], async () => {
      throw new Error("Access denied");
    }),
    /Access denied/,
  );
});

test("group appends preserve order and reuse the same array", () => {
  const map = new Map<string, string[]>();
  appendDashboardGroup(map, "team", "a");
  const first = map.get("team");
  appendDashboardGroup(map, "team", "b");
  appendDashboardGroup(map, "other", "c");
  assert.equal(map.get("team"), first);
  assert.deepEqual(map.get("team"), ["a", "b"]);
  assert.deepEqual(map.get("other"), ["c"]);
});

test("root workspace pagination loads beyond the usual REST row cap", async () => {
  const source = Array.from({ length: 1201 }, (_, index) => index);
  const calls: number[][] = [];
  const result = await collectDashboardPages(async (from, to) => {
    calls.push([from, to]);
    return source.slice(from, to + 1);
  });
  assert.deepEqual(result, source);
  assert.deepEqual(calls, [
    [0, 499],
    [500, 999],
    [1000, 1499],
  ]);
});

test("bounded paging accepts an exact safety limit but never silently truncates", async () => {
  const maximum = dashboardPageSize * dashboardMaxPages;
  const load = (size: number) => async (from: number, to: number) =>
    Array.from({ length: Math.max(0, Math.min(size, to + 1) - from) }, (_, i) => from + i);
  assert.equal((await collectDashboardPages(load(maximum))).length, maximum);
  await assert.rejects(collectDashboardPages(load(maximum + 1)), /safety limit/);
});

test("missing, invalid or failed exact counts are not treated as zero", () => {
  assert.equal(requireDashboardCount({ count: 0, error: null }), 0);
  assert.equal(requireDashboardCount({ count: 12001, error: null }), 12001);
  for (const count of [null, NaN, Infinity, -1, 1.5]) {
    assert.throws(() => requireDashboardCount({ count, error: null }), /exact workspace count/);
  }
  assert.throws(
    () => requireDashboardCount({ count: 0, error: { message: "Access denied" } }),
    /Access denied/,
  );
});

test("verified analytics loads every delivery past the default REST cap", async () => {
  const source = Array.from({ length: 1201 }, (_, index) => ({ id: String(index) }));
  const result = await collectVerifiedDashboardPages(async (from, to) => ({
    data: source.slice(from, to + 1),
    error: null,
    count: source.length,
  }));
  assert.deepEqual(result, source);
});

test("verified analytics rejects a partial response rather than publishing incomplete figures", async () => {
  await assert.rejects(
    collectVerifiedDashboardPages(async () => ({
      data: [{ id: "first" }],
      error: null,
      count: 2,
    })),
    /incomplete/,
  );
});

test("verified analytics rejects duplicate records and changing counts", async () => {
  const firstPage = Array.from({ length: dashboardPageSize }, (_, index) => ({
    id: String(index),
  }));
  await assert.rejects(
    collectVerifiedDashboardPages(async (from) => ({
      data: from === 0 ? firstPage : [{ id: "0" }],
      error: null,
      count: dashboardPageSize + 1,
    })),
    /Duplicate/,
  );
  await assert.rejects(
    collectVerifiedDashboardPages(async (from) => ({
      data: from === 0 ? firstPage : [{ id: "last" }],
      error: null,
      count: dashboardPageSize + (from === 0 ? 1 : 2),
    })),
    /changed during loading/,
  );
});

test("verified analytics distinguishes empty results from unavailable counts", async () => {
  assert.deepEqual(
    await collectVerifiedDashboardPages(async () => ({ data: [], error: null, count: 0 })),
    [],
  );
  await assert.rejects(
    collectVerifiedDashboardPages(async () => ({ data: [], error: null, count: null })),
    /exact workspace count/,
  );
});

test("verified analytics stops after the first page when counts exceed the safety limit", async () => {
  let calls = 0;
  await assert.rejects(
    collectVerifiedDashboardPages(async () => {
      calls++;
      return { data: [], error: null, count: dashboardPageSize * dashboardMaxPages + 1 };
    }),
    /safety limit/,
  );
  assert.equal(calls, 1);
});

test("verified analytics rejects rows outside the requested range and blank IDs", async () => {
  await assert.rejects(
    collectVerifiedDashboardPages(async () => ({
      data: [{ id: "unexpected" }],
      error: null,
      count: 0,
    })),
    /exceed the requested range/,
  );
  await assert.rejects(
    collectVerifiedDashboardPages(async () => ({
      data: [{ id: " " }],
      error: null,
      count: 1,
    })),
    /invalid match record/,
  );
});
