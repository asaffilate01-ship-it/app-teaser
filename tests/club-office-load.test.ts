import assert from "node:assert/strict";
import test from "node:test";
import {
  verifiedOfficeRelatedRows,
  verifiedOfficeRows,
} from "../src/lib/club-office-load.ts";

const source = Array.from({ length: 1201 }, (_, index) => ({
  id: String(index),
  organisation_id: "club",
  event_id: `event-${index % 90}`,
}));

test("club office reads every row beyond the usual API cap", async () => {
  const rows = await verifiedOfficeRows("club", async (from, to) => ({
    data: source.slice(from, to + 1),
    count: source.length,
    error: null,
  }));
  assert.deepEqual(rows, source);
});

test("verified match-day reads fail on missing counts or wrong organisation", async () => {
  await assert.rejects(
    verifiedOfficeRows("club", async () => ({ data: [], count: null, error: null })),
  );
  await assert.rejects(
    verifiedOfficeRows("club", async () => ({
      data: [{ ...source[0]!, organisation_id: "other" }],
      count: 1,
      error: null,
    })),
    /current workspace/,
  );
});

test("related rows are loaded in bounded parent batches without duplicates", async () => {
  const parents = Array.from({ length: 90 }, (_, index) => `event-${index}`);
  const batches = new Set<string>();
  const rows = await verifiedOfficeRelatedRows(
    "club",
    [...parents, parents[0]!],
    (row: (typeof source)[number]) => row.event_id,
    async (ids, from, to) => {
      assert.ok(ids.length <= 80);
      batches.add(ids.join(","));
      const matching = source.filter((row) => ids.includes(row.event_id));
      return { data: matching.slice(from, to + 1), count: matching.length, error: null };
    },
  );
  assert.equal(batches.size, 2);
  assert.equal(new Set(rows.map((row) => row.id)).size, source.length);
});

test("related reads reject misplaced records and do not query empty parent scopes", async () => {
  await assert.rejects(
    verifiedOfficeRelatedRows(
      "club",
      ["event-1"],
      (row: (typeof source)[number]) => row.event_id,
      async () => ({ data: [source[0]!], count: 1, error: null }),
    ),
    /Related club office/,
  );
  const result = await verifiedOfficeRelatedRows(
    "club",
    [],
    (row: (typeof source)[number]) => row.event_id,
    async () => {
      throw new Error("Unexpected read");
    },
  );
  assert.deepEqual(result, []);
});
