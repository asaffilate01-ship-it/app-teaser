import { getCloudClient } from "@/lib/cloud";
import { appendDashboardGroup, collectVerifiedDashboardPages } from "./dashboard-load.ts";
import type { InsightBall, InsightInningsData } from "@/lib/match-insights";
import { InsightProgressError, verifyInsightProgress } from "./insight-progress.ts";
import { requireComparisonRevision, type CompletedComparisonScope } from "./match-comparison.ts";
import {
  readInsightDelivery,
  readInsightInnings,
  readInsightMatchRevision,
  verifyInsightRevision,
} from "./insight-records.ts";

export type InsightInnings = InsightInningsData & {
  progressVerification: "consistent" | "unavailable";
};

/** Loads recorded delivery evidence using the existing member-scoped read policies. */
export async function loadMatchInsights(
  matchId: string,
  comparison?: CompletedComparisonScope,
): Promise<InsightInnings[]> {
  const client = getCloudClient();
  const revision = async () => {
    if (comparison) {
      const { data, error } = await client
        .from("matches")
        .select("id,updated_at,home_team_id,away_team_id,status,live_state,owner_organisation_id")
        .eq("id", matchId)
        .eq("owner_organisation_id", comparison.organisationId)
        .single();
      if (error) throw error;
      const record = readInsightMatchRevision(data, matchId);
      requireComparisonRevision(record, data.owner_organisation_id, comparison);
      return record;
    }
    const { data, error } = await client
      .from("matches")
      .select("id,updated_at,home_team_id,away_team_id,status,live_state")
      .eq("id", matchId)
      .single();
    if (error) throw error;
    return readInsightMatchRevision(data, matchId);
  };
  const before = await revision();
  const [inningsRows, deliveryRows] = await Promise.all([
    collectVerifiedDashboardPages((from, to) =>
      client
        .from("innings")
        .select(
          "id,innings_number,batting_team_id,bowling_team_id,target,runs,wickets,legal_balls",
          { count: "exact" },
        )
        .eq("match_id", matchId)
        .order("innings_number")
        .order("id")
        .range(from, to),
    ),
    collectVerifiedDashboardPages((from, to) =>
      client
        .from("deliveries")
        .select(
          "id,innings_id,sequence,over_number,legal_ball,batter_runs,total_runs,extras,wicket,striker_id,non_striker_id,bowler_id,fielding_zone,dismissal",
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
  let previous = 0;
  for (const row of deliveryRows) {
    const { inningsId, sequence, ball } = readInsightDelivery(row);
    if (!inningsIds.has(inningsId) || sequence <= previous)
      throw new InsightProgressError(
        "Match deliveries changed during loading. Refresh the analysis.",
      );
    previous = sequence;
    appendDashboardGroup(ballsByInnings, inningsId, ball);
  }
  const innings = inningsRows.map((row) =>
    readInsightInnings(row, ballsByInnings.get(row.id) ?? [], before.home, before.away),
  );
  for (let i = 1; i < innings.length; i++) {
    if (innings[i]!.number <= innings[i - 1]!.number)
      throw new InsightProgressError("Innings order could not be verified. Refresh the analysis.");
  }
  const after = await revision();
  verifyInsightRevision(before, after);
  const progressVerification = verifyInsightProgress(innings, after.state["progress"]);
  if (comparison && progressVerification !== "consistent")
    throw new InsightProgressError("Complete score evidence is required for comparison.");
  return innings.map((item) => ({ ...item, progressVerification }));
}
