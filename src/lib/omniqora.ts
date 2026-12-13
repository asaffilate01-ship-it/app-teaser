import { getCloudClient } from "@/lib/cloud";
import {
  readIntelligenceConnection,
  readIntelligenceHistory,
  readIntelligenceRequest,
} from "./intelligence-evidence";

export type IntelligenceTask =
  | "match_insights"
  | "batting_coach"
  | "bowling_coach"
  | "fielding_review"
  | "training_plan"
  | "analyst_agent";

export const intelligenceTaskOptions: { value: IntelligenceTask; label: string }[] = [
  { value: "match_insights", label: "Match insights" },
  { value: "batting_coach", label: "Batting coach" },
  { value: "bowling_coach", label: "Bowling coach" },
  { value: "fielding_review", label: "Fielding review" },
  { value: "training_plan", label: "Training plan" },
  { value: "analyst_agent", label: "AI match analyst" },
];

export interface IntelligenceRequest {
  requestId: string;
  task: IntelligenceTask;
  status: string;
  requestedAt?: string;
  sourceRevision?: string;
  summary?: string | null;
  recommendations?: string[];
  provider?: string | null;
  model?: string | null;
  humanReviewRequired: true;
  reservedMinor?: number;
  currency?: "GBP" | "EUR" | "USD";
}

export interface IntelligenceConnection {
  connection: "verified";
  entitlementActive: true;
  modelExecutionReady: boolean;
  budgetedAdmissionRequired: true;
}

export interface BudgetedIntelligenceReceipt {
  requestId: string;
  task: IntelligenceTask;
  status: "queued" | "starting" | "reconcile_required";
  humanReviewRequired: true;
  reused?: boolean;
  /** Approved reserved upper bound only, NOT actual provider expenditure. */
  reservedMinor?: number;
  currency?: "GBP" | "EUR" | "USD";
  modelExecutionReady?: false;
}

type GatewayRequest =
  | { operation: "run.list"; organisationId: string; matchId: string }
  | { operation: "connection.verify"; organisationId: string; matchId: string }
  | { operation: "run.get"; organisationId: string; matchId: string; requestId: string }
  | {
      operation: "run.start.budgeted";
      organisationId: string;
      matchId: string;
      task: IntelligenceTask;
      sourceRevision: string;
    };

async function invokeIntelligence(body: GatewayRequest): Promise<unknown> {
  const { data, error } = await getCloudClient().functions.invoke("omniqora-intelligence", {
    body,
  });
  if (error) {
    // Only the Edge Function's curated error field may be shown to the user.
    const response = error.context;
    if (response instanceof Response) {
      const payload: unknown = await response
        .clone()
        .json()
        .catch(() => null);
      if (payload && typeof payload === "object") {
        const message = (payload as Record<string, unknown>)["error"];
        if (typeof message === "string" && message.length <= 200) {
          throw new Error(message);
        }
      }
    }
    throw new Error("CricLume intelligence is not yet available in Lovable Cloud.");
  }
  return data;
}

export async function readIntelligence(input: {
  organisationId: string;
  matchId: string;
  requestId: string;
}) {
  return readIntelligenceRequest(await invokeIntelligence({ operation: "run.get", ...input }), {
    requestId: input.requestId,
  });
}

export async function listIntelligence(input: { organisationId: string; matchId: string }) {
  return readIntelligenceHistory(await invokeIntelligence({ operation: "run.list", ...input }));
}

/** No model inference or charge. Verifies live tenant-scoped Omniqora access only. */
export async function verifyIntelligenceConnection(input: {
  organisationId: string;
  matchId: string;
}) {
  return readIntelligenceConnection(
    await invokeIntelligence({ operation: "connection.verify", ...input }),
  );
}

/**
 * Activation is enforced by the Lovable Supabase Edge Function and independently
 * by Omniqora's reviewed pilot, model-rate and worker/budget settings.
 * A browser may not select any model, tool, tariff or payment details.
 */
export async function requestBudgetedIntelligence(input: {
  organisationId: string;
  matchId: string;
  task: IntelligenceTask;
  sourceRevision: string;
}) {
  return readIntelligenceRequest(
    await invokeIntelligence({ operation: "run.start.budgeted", ...input }),
    { task: input.task },
  );
}
