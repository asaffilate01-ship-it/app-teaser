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
    title: "P0 — Production foundation",
    checks: ["core", "backup"],
    evidence:
      "Verify current deployment, migration parity, CI, RLS and database/Storage restoration.",
  },
  {
    title: "P1 — Premium product experience",
    checks: ["core", "analysis"],
    evidence:
      "Verify role navigation, phone bottom menu, tablet/desktop layouts and accessibility.",
  },
  {
    title: "P2 — Scoring and live cricket",
    checks: ["core", "rain"],
    evidence: "Test full two-device matches, offline replay, disputes and public scoreboards.",
  },
  {
    title: "P3 — Vision and broadcasting",
    checks: [
      "media",
      "video",
      "cloud-capture",
      "cloud-match-auto",
      "cloud-archive-check",
      "private-media-import",
    ],
    evidence:
      "Verify consent, camera capture, private storage, synchronisation, deletion and replay.",
  },
  {
    title: "P4 — AI and intelligence",
    checks: ["intelligence", "omniqora", "omniqora-link", "mcp", "paid-ai"],
    evidence:
      "Verify scoped tenant admission, evidence tools, model budgets and actual usage receipts.",
  },
  {
    title: "P5 — Clubs, leagues and academies",
    checks: ["core"],
    evidence:
      "Complete organisation onboarding, fixtures, officials, training and guardian workflows.",
  },
  {
    title: "P6 — Payments and commerce",
    checks: ["billing"],
    evidence: "Reconcile authorised payments, subscriptions, tickets, fees and entitlements.",
  },
  {
    title: "P7 — Integration ecosystem",
    checks: ["email"],
    evidence:
      "Verify approved receiving APIs, signed events, consent, replay protection and revocation.",
  },
  {
    title: "P8 — Production acceptance",
    checks: ["core", "backup"],
    evidence:
      "Complete two-organisation field pilot, security tests, monitoring and recovery rehearsal.",
  },
  {
    title: "P9 — Native mobile distribution",
    checks: [],
    evidence:
      "Test native capture, signed iOS/Android builds, privacy declarations and closed testing.",
  },
  {
    title: "P10 — Advanced cricket analytics",
    checks: ["analysis", "media"],
    evidence:
      "Calibrate tracking and validate performance metrics; never imply unvalidated officiating.",
  },
  {
    title: "P11 — White-label and internationalisation",
    checks: ["core", "rain"],
    evidence:
      "Verify regional rules, currencies, translated flows, tenant domains and entitlements.",
  },
  {
    title: "P12 — Commercial launch and scale",
    checks: ["billing", "email", "backup"],
    evidence:
      "Verify customer onboarding, operational support, recovery, reliability and commercial approval.",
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
