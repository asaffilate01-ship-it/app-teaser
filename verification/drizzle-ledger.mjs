import { createHash } from "node:crypto";
import { approvedProjectRef, evaluateReleaseEvidence } from "../src/lib/release-readiness.ts";

const migrationTag = /^\d{4}_[a-z0-9_]+$/;
const sha256 = /^[a-f0-9]{64}$/;
const commitSha = /^[a-f0-9]{40}$/;
const maxAgeMs = 24 * 60 * 60_000;

function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Build the canonical ordered inventory from exact committed SQL bytes. */
export function sourceDrizzleLedger(journal, sqlNames, readSql) {
  if (
    !object(journal) ||
    journal.version !== "7" ||
    journal.dialect !== "postgresql" ||
    !Array.isArray(journal.entries) ||
    journal.entries.length === 0 ||
    journal.entries.length > 1000
  )
    throw new Error("Invalid Drizzle journal");
  let previous = 0;
  const tags = new Set();
  const entries = journal.entries.map((entry, index) => {
    if (
      !object(entry) ||
      entry.idx !== index ||
      entry.version !== "7" ||
      !Number.isSafeInteger(entry.when) ||
      entry.when <= previous ||
      typeof entry.tag !== "string" ||
      !migrationTag.test(entry.tag) ||
      !entry.tag.startsWith(String(index).padStart(4, "0") + "_") ||
      tags.has(entry.tag)
    )
      throw new Error("Invalid or non-monotonic Drizzle journal entry");
    previous = entry.when;
    tags.add(entry.tag);
    const sql = readSql(entry.tag + ".sql");
    if (typeof sql !== "string" || !sql.trim()) throw new Error("Missing migration SQL");
    return {
      tag: entry.tag,
      createdAt: String(entry.when),
      sha256: createHash("sha256").update(sql, "utf8").digest("hex"),
    };
  });
  if (
    !Array.isArray(sqlNames) ||
    sqlNames.length !== entries.length ||
    new Set(sqlNames).size !== entries.length ||
    sqlNames.some((name) => typeof name !== "string" || !tags.has(name.replace(/\.sql$/, "")))
  )
    throw new Error("SQL inventory does not match the Drizzle journal");
  return entries;
}

/** A fresh operator-collected snapshot is evidence, not a live database connection. */
export function auditHostedDrizzleLedger(source, evidence, releaseSha, now) {
  const invalid = (reason) => ({
    complete: false,
    prefixMatched: false,
    sourceCount: source.length,
    appliedCount: null,
    pending: [],
    reason,
  });
  if (
    !object(evidence) ||
    !commitSha.test(releaseSha) ||
    evidence.releaseSha !== releaseSha ||
    evidence.projectRef !== approvedProjectRef
  )
    return invalid("wrong-project-or-release");
  const checked = Date.parse(evidence.checkedAt);
  if (
    typeof evidence.checkedAt !== "string" ||
    !Number.isFinite(checked) ||
    !Number.isFinite(now) ||
    new Date(checked).toISOString() !== evidence.checkedAt ||
    checked > now + 60_000 ||
    now - checked > maxAgeMs
  )
    return invalid("stale-or-invalid-snapshot");
  const rows = evidence.migrations;
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > source.length)
    return invalid("invalid-hosted-inventory");
  for (let i = 0; i < rows.length; i += 1) {
    const actual = rows[i];
    const expected = source[i];
    if (
      !object(actual) ||
      typeof actual.createdAt !== "string" ||
      typeof actual.sha256 !== "string" ||
      !sha256.test(actual.sha256) ||
      actual.createdAt !== expected.createdAt ||
      actual.sha256 !== expected.sha256
    )
      return invalid("timestamp-or-hash-mismatch");
  }
  const pending = source.slice(rows.length).map((entry) => entry.tag);
  return {
    complete: pending.length === 0,
    prefixMatched: true,
    sourceCount: source.length,
    appliedCount: rows.length,
    pending,
    reason: pending.length ? "pending-migrations" : "exact-match",
  };
}

/** Pre-deploy checks deliberately exclude tests that can only occur after function deployment. */
export function backendDeployEvidenceReady(bundle, releaseSha, now) {
  if (!object(bundle) || !object(bundle.checks)) return false;
  const report = evaluateReleaseEvidence(bundle, "p0", releaseSha, now);
  const required = [
    "green_main_build",
    "correct_backend_and_schema",
    "recent_database_backup",
    "database_and_private_media_restore",
  ];
  return (
    report.environmentMatched &&
    required.every((id) => report.results.some((r) => r.id === id && r.status === "verified"))
  );
}
