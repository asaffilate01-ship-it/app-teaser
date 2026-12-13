import assert from "node:assert/strict";
import test from "node:test";
import {
  auditHostedDrizzleLedger,
  backendDeployEvidenceReady,
  sourceDrizzleLedger,
} from "../verification/drizzle-ledger.mjs";
import { approvedProjectRef } from "../src/lib/release-readiness.ts";

const sha = "a".repeat(40);
const now = Date.parse("2026-12-13T09:00:00.000Z");
const journal = {
  version: "7",
  dialect: "postgresql",
  entries: [
    { idx: 0, version: "7", when: 100, tag: "0000_first" },
    { idx: 1, version: "7", when: 101, tag: "0001_second" },
  ],
};
const names = ["0000_first.sql", "0001_second.sql"];
const source = sourceDrizzleLedger(journal, names, (name: string) => "select '" + name + "';");
const snapshot = {
  projectRef: approvedProjectRef,
  releaseSha: sha,
  checkedAt: new Date(now).toISOString(),
  migrations: source.map(({ createdAt, sha256 }) => ({ createdAt, sha256 })),
};

test("source manifest detects orphaned, missing or reordered migration entries", () => {
  assert.equal(source.length, 2);
  assert.match(source[0]!.sha256, /^[a-f0-9]{64}$/);
  assert.throws(() => sourceDrizzleLedger(journal, [names[0]], () => "select 1"));
  assert.throws(() => sourceDrizzleLedger(journal, [...names, "0002_orphan.sql"], () => "select 1"));
  assert.throws(() =>
    sourceDrizzleLedger(
      { ...journal, entries: [...journal.entries].reverse() },
      names,
      () => "select 1",
    ),
  );
  assert.throws(() => sourceDrizzleLedger(journal, names, () => ""));
});

test("exact hosted history passes; a matching prefix remains blocked with pending source tags", () => {
  assert.equal(auditHostedDrizzleLedger(source, snapshot, sha, now).complete, true);
  const partial = auditHostedDrizzleLedger(
    source,
    { ...snapshot, migrations: snapshot.migrations.slice(0, 1) },
    sha,
    now,
  );
  assert.equal(partial.complete, false);
  assert.equal(partial.prefixMatched, true);
  assert.deepEqual(partial.pending, ["0001_second"]);
});

test("wrong release, stale snapshot, changed hashes and duplicate rows all fail closed", () => {
  for (const evidence of [
    null,
    { ...snapshot, projectRef: "other" },
    { ...snapshot, releaseSha: "b".repeat(40) },
    { ...snapshot, checkedAt: new Date(now - 25 * 3600_000).toISOString() },
    { ...snapshot, checkedAt: new Date(now + 120_000).toISOString() },
    { ...snapshot, migrations: [] },
    { ...snapshot, migrations: [...snapshot.migrations].reverse() },
    { ...snapshot, migrations: [snapshot.migrations[0], snapshot.migrations[0]] },
    { ...snapshot, migrations: [...snapshot.migrations, snapshot.migrations[1]] },
    {
      ...snapshot,
      migrations: [
        { ...snapshot.migrations[0], sha256: "f".repeat(64) },
        snapshot.migrations[1],
      ],
    },
  ]) {
    const result = auditHostedDrizzleLedger(source, evidence, sha, now);
    assert.equal(result.complete, false);
    assert.equal(result.prefixMatched, false);
  }
});

test("backend deployment requires current recovery and schema evidence, not future field tests", () => {
  const proof = {
    passed: true,
    checkedAt: new Date(now).toISOString(),
    checkedBy: "Fixture reviewer",
    evidenceUrl: "https://evidence.invalid/review",
  };
  const bundle = {
    projectRef: approvedProjectRef,
    releaseSha: sha,
    checks: {
      green_main_build: proof,
      correct_backend_and_schema: proof,
      recent_database_backup: proof,
      database_and_private_media_restore: proof,
    },
  };
  assert.equal(backendDeployEvidenceReady(bundle, sha, now), true);
  assert.equal(backendDeployEvidenceReady({ ...bundle, checks: {} }, sha, now), false);
  assert.equal(backendDeployEvidenceReady(bundle, sha, now + 37 * 3600_000), false);
  assert.equal(backendDeployEvidenceReady(bundle, "b".repeat(40), now), false);
});
