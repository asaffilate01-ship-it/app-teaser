import type { IntelligenceConnection, IntelligenceRequest, IntelligenceTask } from "./omniqora";

const tasks = new Set([
  "match_insights",
  "batting_coach",
  "bowling_coach",
  "fielding_review",
  "training_plan",
  "analyst_agent",
]);
const statuses = new Set([
  "starting",
  "queued",
  "running",
  "waiting_review",
  "completed",
  "failed",
  "cancelled",
  "stale",
  "reconcile_required",
]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Intelligence response could not be verified.");
  return value as Record<string, unknown>;
}

function optionalText(value: unknown, max: number): string | null {
  if (value == null) return null;
  if (typeof value !== "string" || value.length > max)
    throw new Error("Invalid advisory text.");
  return value;
}

function optionalDate(value: unknown): string | undefined {
  if (value == null) return undefined;
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value)))
    throw new Error("Invalid advisory source date.");
  return value;
}

export function readIntelligenceConnection(value: unknown): IntelligenceConnection {
  const row = record(value);
  if (
    row["connection"] !== "verified" ||
    row["entitlementActive"] !== true ||
    row["budgetedAdmissionRequired"] !== true ||
    typeof row["modelExecutionReady"] !== "boolean"
  )
    throw new Error("The scoped connection could not be verified.");
  return {
    connection: "verified",
    entitlementActive: true,
    budgetedAdmissionRequired: true,
    modelExecutionReady: row["modelExecutionReady"],
  };
}

/** Explicitly reconstruct the allowed advisory fields; never pass through arbitrary tool actions. */
export function readIntelligenceRequest(
  value: unknown,
  options: { history?: boolean; requestId?: string; task?: IntelligenceTask } = {},
): IntelligenceRequest {
  const row = record(value);
  if (
    typeof row["requestId"] !== "string" ||
    !uuid.test(row["requestId"]) ||
    (options.requestId !== undefined && row["requestId"] !== options.requestId) ||
    typeof row["task"] !== "string" ||
    !tasks.has(row["task"]) ||
    (options.task !== undefined && row["task"] !== options.task) ||
    typeof row["status"] !== "string" ||
    !statuses.has(row["status"]) ||
    (!options.history && row["humanReviewRequired"] !== true)
  )
    throw new Error("Intelligence request identity or state could not be verified.");
  const result: IntelligenceRequest = {
    requestId: row["requestId"],
    task: row["task"] as IntelligenceTask,
    status: row["status"],
    humanReviewRequired: true,
  };
  const requestedAt = optionalDate(row["requestedAt"]);
  const sourceRevision = optionalDate(row["sourceRevision"]);
  if (requestedAt) result.requestedAt = requestedAt;
  if (sourceRevision) result.sourceRevision = sourceRevision;
  // Only completed, revision-bound results are displayable as advice.
  if (!options.history && row["status"] === "completed" && sourceRevision) {
    result.summary = optionalText(row["summary"], 6000);
    const items = row["recommendations"] ?? [];
    if (
      !Array.isArray(items) ||
      items.length > 8 ||
      items.some((item) => typeof item !== "string" || item.length > 600)
    )
      throw new Error("Invalid advisory recommendations.");
    result.recommendations = items as string[];
    result.provider = optionalText(row["provider"], 100);
    result.model = optionalText(row["model"], 120);
  }
  if (row["reservedMinor"] != null || row["currency"] != null) {
    if (
      typeof row["reservedMinor"] !== "number" ||
      !Number.isSafeInteger(row["reservedMinor"]) ||
      row["reservedMinor"] <= 0 ||
      row["reservedMinor"] > 10000 ||
      (row["currency"] !== "GBP" && row["currency"] !== "EUR" && row["currency"] !== "USD")
    )
      throw new Error("Invalid budget reservation receipt.");
    result.reservedMinor = row["reservedMinor"];
    result.currency = row["currency"];
  }
  return result;
}

export function readIntelligenceHistory(value: unknown) {
  const row = record(value);
  if (!Array.isArray(row["requests"]) || row["requests"].length > 10)
    throw new Error("Intelligence history unavailable.");
  const requests = row["requests"].map((item) => readIntelligenceRequest(item, { history: true }));
  if (new Set(requests.map((item) => item.requestId)).size !== requests.length)
    throw new Error("Duplicate intelligence history records.");
  return {
    requests,
    complete: row["hasMore"] === false,
    sourceRevision: optionalDate(row["sourceRevision"]),
  };
}

/** Exact revision comparison is intentionally conservative, including absent legacy metadata. */
export function advisoryCurrent(
  report: IntelligenceRequest,
  revision: string | undefined,
): boolean {
  return Boolean(
    revision &&
      report.sourceRevision &&
      report.sourceRevision === revision &&
      report.status === "completed",
  );
}
