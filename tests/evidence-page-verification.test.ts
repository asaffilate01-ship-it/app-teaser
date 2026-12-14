import assert from "node:assert/strict";
import test from "node:test";
import { verifyEvidencePage } from "../src/lib/evidence-page-verification.ts";

const rows = [{ id: "a" }, { id: "b" }, { id: "c" }];

test("verified page keeps a sentinel separate from displayed evidence and counts", () => {
  assert.deepEqual(verifyEvidencePage(rows, 7, 0, 2), {
    files: rows.slice(0, 2),
    total: 7,
    first: 1,
    last: 2,
    hasMore: true,
  });
  assert.deepEqual(verifyEvidencePage(rows.slice(0, 1), 7, 6, 2), {
    files: rows.slice(0, 1),
    total: 7,
    first: 7,
    last: 7,
    hasMore: false,
  });
});

test("verified empty results distinguish zero records from an out-of-range page", () => {
  assert.equal(verifyEvidencePage([], 0, 0, 24).total, 0);
  assert.deepEqual(verifyEvidencePage([], 1, 24, 24), {
    files: [],
    total: 1,
    first: 0,
    last: 0,
    hasMore: false,
  });
});

test("partial, duplicate, oversized or uncounted evidence fails closed", () => {
  assert.throws(() => verifyEvidencePage(rows.slice(0, 2), 7, 0, 2));
  assert.throws(() => verifyEvidencePage(rows, 2, 0, 2));
  assert.throws(() => verifyEvidencePage([rows[0]!, rows[0]!], 2, 0, 2));
  assert.throws(() => verifyEvidencePage([{ id: " " }], 1, 0, 2));
  assert.throws(() => verifyEvidencePage(null, 0, 0, 2));
  assert.throws(() => verifyEvidencePage([], null, 0, 2));
  assert.throws(() => verifyEvidencePage([], -1, 0, 2));
  assert.throws(() => verifyEvidencePage([], 1, -1, 2));
});
