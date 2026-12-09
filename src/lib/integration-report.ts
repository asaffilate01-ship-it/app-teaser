import type { PlatformRole } from "./platform.ts";

/** Configuration evidence only. This report does not authorise production release. */
export const integrationReportLifetimeMs = 10 * 60_000;

export const integrationCheckStatuses = [
  "verified",
  "configured",
  "missing",
  "unavailable",
  "disabled",
  "unverified",
] as const;

export type IntegrationCheckStatus = (typeof integrationCheckStatuses)[number];

export type IntegrationCheck = {
  id: string;
  label: string;
  status: IntegrationCheckStatus;
  detail: string;
};

export type IntegrationReport = {
  checkedAt: string;
  checks: IntegrationCheck[];
};

const requiredChecks = [
  ["core", "Core database schema"],
  ["analysis", "Analysis database schema"],
  ["media", "Media database schema"],
  ["intelligence", "Intelligence database schema"],
  ["billing", "Billing"],
  ["email", "Email delivery"],
  ["video", "Video processing"],
  ["rain", "Rain-rule provider"],
  ["omniqora", "Omniqora"],
  ["omniqora-link", "Selected organisation AI binding"],
  ["mcp", "Read-only MCP connector"],
  ["cloud-capture", "Cloud camera recording"],
  ["cloud-match-auto", "Automatic cloud recording"],
  ["cloud-archive-check", "Cloud archive inspection"],
  ["private-media-import", "Private media ingestion"],
  ["paid-ai", "Paid AI"],
  ["backup", "Backup recovery"],
] as const;

function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function boundedText(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

export function parseIntegrationReport(value: unknown): IntegrationReport | null {
  if (!object(value) || typeof value["checkedAt"] !== "string") return null;
  const checkedAt = value["checkedAt"];
  const rows = value["checks"];
  if (!Number.isFinite(Date.parse(checkedAt)) || !Array.isArray(rows)) return null;
  if (rows.length === 0 || rows.length > 64) return null;
  const seen = new Set<string>();
  const checks: IntegrationCheck[] = [];
  for (const row of rows) {
    if (!object(row)) return null;
    const { id, label, status, detail } = row;
    if (
      !boundedText(id, 64) ||
      !/^[a-z0-9-]+$/.test(id) ||
      seen.has(id) ||
      !boundedText(label, 160) ||
      !boundedText(detail, 1200) ||
      !(integrationCheckStatuses as readonly unknown[]).includes(status)
    ) {
      return null;
    }
    seen.add(id);
    checks.push({ id, label, status: status as IntegrationCheckStatus, detail });
  }
  return { checkedAt, checks };
}

export function integrationReportCurrent(report: IntegrationReport, nowMs: number): boolean {
  const time = Date.parse(report.checkedAt);
  return (
    Number.isFinite(time) &&
    Number.isFinite(nowMs) &&
    time <= nowMs + 60_000 &&
    nowMs - time < integrationReportLifetimeMs
  );
}

export function summarizeIntegrationReport(report: IntegrationReport) {
  const ids = new Set(report.checks.map((check) => check.id));
  return {
    missingChecks: requiredChecks.filter(([id]) => !ids.has(id)).map(([, label]) => label),
    responded: report.checks.filter((check) => check.status === "verified").length,
    configured: report.checks.filter((check) => check.status === "configured").length,
    needsAttention: report.checks.filter(
      (check) => check.status === "missing" || check.status === "unavailable",
    ).length,
    disabled: report.checks.filter((check) => check.status === "disabled").length,
    unverified: report.checks.filter((check) => check.status === "unverified").length,
  };
}

export const integrationStatusLabels: Record<IntegrationCheckStatus, string> = {
  verified: "Check responded",
  configured: "Configuration present",
  missing: "Configuration missing",
  unavailable: "Check unavailable",
  disabled: "Disabled",
  unverified: "Not verified",
};

/** Put blockers and missing proof ahead of optional or configured services. */
export function integrationChecksForDisplay(report: IntegrationReport, needsActionOnly: boolean) {
  const priorities: Record<IntegrationCheckStatus, number> = {
    missing: 0,
    unavailable: 1,
    unverified: 2,
    configured: 3,
    verified: 4,
    disabled: 5,
  };
  return report.checks
    .filter((check) => !needsActionOnly || priorities[check.status] < 3)
    .sort((a, b) => priorities[a.status] - priorities[b.status]);
}

/** Copy only known check names and enum values, never provider details or identifiers. */
export function safeIntegrationSummary(report: IntegrationReport, nowMs: number): string | null {
  if (!integrationReportCurrent(report, nowMs)) return null;
  return [
    "CricLume configuration report — not production release approval",
    "Checked: " + new Date(report.checkedAt).toISOString(),
    ...requiredChecks.map(([id, label]) => {
      const check = report.checks.find((item) => item.id === id);
      return label + ": " + (check ? integrationStatusLabels[check.status] : "Not returned");
    }),
  ].join("\n");
}

/** Matches the integration-readiness Edge Function's active membership roles. */
export function canCheckIntegrationReadiness(role: PlatformRole): boolean {
  return ["owner", "league_admin", "club_admin"].includes(role);
}

export const releaseEvidencePhases = [
  {
    title: "1. Infrastructure",
    checks: ["core", "backup"],
    evidence:
      "Confirm deployed schema, TLS, monitoring, access policies and database/Storage restore.",
  },
  {
    title: "2. Match-day reliability",
    checks: ["core"],
    evidence:
      "Test two-device scoring, offline replay, conflicts, corrections and result sign-off.",
  },
  {
    title: "3. Role-based workspaces",
    checks: ["core", "analysis"],
    evidence: "Test each authorised role, tenant switching, safeguarding and restricted records.",
  },
  {
    title: "4. Native and PWA",
    checks: [],
    evidence: "Test supported iOS/Android devices, offline installation and signed native builds.",
  },
  {
    title: "5. Club commerce",
    checks: ["billing", "email"],
    evidence: "Reconcile test payments, subscription changes, receipts and webhook retries.",
  },
  {
    title: "6. Broadcasting",
    checks: [
      "media",
      "video",
      "cloud-capture",
      "cloud-match-auto",
      "cloud-archive-check",
      "private-media-import",
    ],
    evidence:
      "Test consented camera pairing, network recovery, recording, private storage and deletion.",
  },
  {
    title: "7. AI and MCP",
    checks: ["intelligence", "omniqora", "omniqora-link", "mcp", "paid-ai"],
    evidence:
      "Verify tenant credentials, worker certification, privacy, budget limits and read-only tools.",
  },
  {
    title: "8. Public experience",
    checks: ["core", "rain"],
    evidence:
      "Test public scores, publication revocation, accessibility, sharing and fixture calendars.",
  },
] as const;

/** Evidence roadmap, never a release approval or inference of live provider acceptance. */
export function releaseEvidence(report: IntegrationReport) {
  return releaseEvidencePhases.map((phase) => ({
    title: phase.title,
    evidence: phase.evidence,
    checks: phase.checks.map((id) => ({
      id,
      label: requiredChecks.find(([key]) => key === id)?.[1] ?? id,
      status: report.checks.find((check) => check.id === id)?.status ?? ("not-returned" as const),
    })),
  }));
}
