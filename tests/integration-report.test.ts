import assert from "node:assert/strict";
import test from "node:test";
import {
  integrationChecksForDisplay,
  canCheckIntegrationReadiness,
  integrationReportCurrent,
  integrationReportLifetimeMs,
  parseIntegrationReport,
  releaseEvidence,
  safeIntegrationSummary,
  summarizeIntegrationReport,
} from "../src/lib/integration-report.ts";

const now = Date.parse("2026-11-27T05:30:00Z");
const checkedAt = new Date(now).toISOString();
const core = {
  id: "core",
  label: "Core schema",
  status: "verified",
  detail: "Schema responded.",
};

test("configuration reports reject malformed and ambiguous checks", () => {
  for (const value of [
    null,
    [],
    { checkedAt: "not a date", checks: [core] },
    { checkedAt, checks: [] },
    { checkedAt, checks: [core, core] },
    { checkedAt, checks: [{ ...core, status: "production ready" }] },
    { checkedAt, checks: [{ ...core, detail: "" }] },
    { checkedAt, checks: [{ ...core, id: "invalid id" }] },
    { checkedAt, checks: [{ ...core, label: "a".repeat(161) }] },
    { checkedAt, checks: Array.from({ length: 65 }, (_, i) => ({ ...core, id: String(i) })) },
  ]) {
    assert.equal(parseIntegrationReport(value), null);
  }
});

test("reports are time-limited and reject invalid or excessively future clocks", () => {
  const report = parseIntegrationReport({ checkedAt, checks: [core] });
  assert.ok(report);
  assert.equal(integrationReportCurrent(report, now), true);
  assert.equal(integrationReportCurrent(report, now + integrationReportLifetimeMs - 1), true);
  assert.equal(integrationReportCurrent(report, now + integrationReportLifetimeMs), false);
  assert.equal(integrationReportCurrent(report, now - 60_001), false);
  assert.equal(integrationReportCurrent(report, NaN), false);
});

test("missing expected checks remain visible and configuration never counts as verification", () => {
  const report = parseIntegrationReport({
    checkedAt,
    checks: [
      core,
      { id: "billing", label: "Billing", status: "configured", detail: "Configuration present." },
      { id: "paid-ai", label: "Paid AI", status: "disabled", detail: "Disabled." },
      { id: "backup", label: "Backup", status: "unverified", detail: "Restore not tested." },
      { id: "email", label: "Email", status: "missing", detail: "Missing." },
    ],
  });
  assert.ok(report);
  const summary = summarizeIntegrationReport(report);
  assert.equal(summary.responded, 1);
  assert.equal(summary.configured, 1);
  assert.equal(summary.disabled, 1);
  assert.equal(summary.unverified, 1);
  assert.equal(summary.needsAttention, 1);
  assert.ok(summary.missingChecks.includes("Cloud camera recording"));
  assert.ok(!summary.missingChecks.includes("Backup recovery"));
});

test("readiness prioritises unresolved checks and filters only actionable statuses", () => {
  const report = parseIntegrationReport({
    checkedAt,
    checks: [
      core,
      { ...core, id: "paid-ai", status: "disabled" },
      { ...core, id: "backup", status: "unverified" },
      { ...core, id: "email", status: "missing" },
      { ...core, id: "video", status: "unavailable" },
      { ...core, id: "billing", status: "configured" },
    ],
  });
  assert.ok(report);
  assert.deepEqual(
    integrationChecksForDisplay(report, true).map((check) => check.id),
    ["email", "video", "backup"],
  );
  assert.equal(integrationChecksForDisplay(report, false).length, 6);
  assert.equal(report.checks[0]?.id, "core");
});

test("copied summaries omit supplied labels, details and unknown checks, and expire", () => {
  const report = parseIntegrationReport({
    checkedAt,
    checks: [
      { ...core, label: "private organisation", detail: "private provider detail" },
      { ...core, id: "unknown-service", status: "missing" },
    ],
  });
  assert.ok(report);
  const summary = safeIntegrationSummary(report, now);
  assert.ok(summary);
  assert.match(summary, /Core database schema: Check responded/);
  assert.match(summary, /Billing: Not returned/);
  assert.match(summary, /not production release approval/);
  assert.doesNotMatch(summary, /private organisation|private provider detail|unknown-service/);
  assert.equal(safeIntegrationSummary(report, now + integrationReportLifetimeMs), null);
});

test("configuration access matches server role checks and does not grant billing", () => {
  assert.equal(canCheckIntegrationReadiness("owner"), true);
  assert.equal(canCheckIntegrationReadiness("club_admin"), true);
  assert.equal(canCheckIntegrationReadiness("league_admin"), true);
  assert.equal(canCheckIntegrationReadiness("viewer"), false);
  assert.equal(canCheckIntegrationReadiness("treasurer"), false);
  assert.equal(canCheckIntegrationReadiness("coach"), false);
});

test("all eight release phases show missing and configured evidence without certifying deployment", () => {
  const report = parseIntegrationReport({
    checkedAt,
    checks: [
      core,
      { ...core, id: "mcp", status: "configured", detail: "private value" },
      { ...core, id: "paid-ai", status: "disabled" },
    ],
  });
  assert.ok(report);
  const phases = releaseEvidence(report);
  assert.equal(phases.length, 8);
  assert.equal(phases[3]?.checks.length, 0);
  assert.equal(phases[6]?.checks.find((check) => check.id === "mcp")?.status, "configured");
  assert.equal(
    phases[6]?.checks.find((check) => check.id === "omniqora-link")?.status,
    "not-returned",
  );
  assert.doesNotMatch(JSON.stringify(phases), /private value/);
  assert.match(
    safeIntegrationSummary(report, now) ?? "",
    /Read-only MCP connector: Configuration present/,
  );
});
