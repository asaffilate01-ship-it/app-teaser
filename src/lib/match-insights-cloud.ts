import { getCloudClient } from "@/lib/cloud";
import { appendDashboardGroup, collectVerifiedDashboardPages } from "./dashboard-load.ts";
import type { DismissalType, FieldZone } from "@/lib/cricket";
import type { InsightBall, InsightInningsData } from "@/lib/match-insights";
import { InsightProgressError, verifyInsightProgress } from "./insight-progress.ts";

export type InsightInnings = InsightInningsData;

const count = (value: unknown) => {
  const number = Number(value ?? 0);
  return Number.isFinite(number) && number > 0 ? number : 0;
};

/** Loads every confirmed ball of a match the signed-in member can view, grouped by innings. */
export async function loadMatchInsights(matchId: string): Promise<InsightInnings[]> {
  const client = getCloudClient();
  const [inningsRows, deliveryRows] = await Promise.all([
    collectVerifiedDashboardPages((from, to) =>
      client
        .from("innings")
        .select("id,innings_number,batting_team_id,bowling_team_id,target", { count: "exact" })
        .eq("match_id", matchId)
        .order("innings_number")
        .order("id")
        .range(from, to),
    ),
    collectVerifiedDashboardPages((from, to) =>
      client
        .from("deliveries")
        .select(
          "id,innings_id,sequence,over_number,legal_ball,batter_runs,extras,striker_id,non_striker_id,bowler_id,fielding_zone,dismissal",
          { count: "exact" },
        )
        .eq("match_id", matchId)
        .is("superseded_by", null)
        .is("voided_by_event_id", null)
        .order("sequence")
        .order("id")
        .range(from, to),
    ),
  ]);
  const ballsByInnings = new Map<string, InsightBall[]>();
  const inningsIds = new Set(inningsRows.map((row) => row.id));
  for (const row of deliveryRows as Record<string, unknown>[]) {
    const extras = (row["extras"] ?? {}) as Record<string, unknown>;
    const dismissal = row["dismissal"] as { type?: DismissalType; batterId?: string } | null;
    const ball: InsightBall = {
      over: Number(row["over_number"] ?? 0),
      legal: Boolean(row["legal_ball"]),
      batterRuns: count(row["batter_runs"]),
      wide: count(extras["wide"]),
      noBall: count(extras["noBall"]),
      bye: count(extras["bye"]),
      legBye: count(extras["legBye"]),
      penalty: count(extras["penalty"]),
      strikerId: String(row["striker_id"]),
      nonStrikerId: row["non_striker_id"] ? String(row["non_striker_id"]) : undefined,
      dismissedId: dismissal?.batterId,
      bowlerId: String(row["bowler_id"]),
      fieldZone: ((row["fielding_zone"] as FieldZone | null) ?? "Not recorded") as FieldZone,
      dismissalType: dismissal?.type ?? null,
    };
    const key = String(row["innings_id"]);
    if (!inningsIds.has(key))
      throw new Error("Match innings changed during loading. Refresh the analysis.");
    appendDashboardGroup(ballsByInnings, key, ball);
  }
  const innings = (inningsRows as Record<string, unknown>[]).map((row) => ({
    id: String(row["id"]),
    number: Number(row["innings_number"]),
    battingTeamId: String(row["batting_team_id"]),
    bowlingTeamId: String(row["bowling_team_id"]),
    target: row["target"] == null ? null : Number(row["target"]),
    balls: ballsByInnings.get(String(row["id"])) ?? [],
  }));
  const { data: match, error } = await client
    .from("matches")
    .select("live_state")
    .eq("id", matchId)
    .single();
  if (error) throw error;
  if (!match) throw new InsightProgressError("The match score could not be verified.");
  const state = (match.live_state ?? {}) as Record<string, unknown>;
  verifyInsightProgress(innings, state["progress"]);
  return innings;
}
