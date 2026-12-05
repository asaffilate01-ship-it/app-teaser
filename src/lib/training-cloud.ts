import { getCloudClient } from "@/lib/cloud";
import { collectVerifiedDashboardPages } from "@/lib/dashboard-load";
import type {
  Attendance,
  Session,
  Goal,
  Feedback,
  Fitness,
  TrainingOperations,
} from "./training-contract";

async function mustReceipt(
  request: PromiseLike<{ data: unknown; error: { message: string } | null }>,
) {
  const { data, error } = await request;
  if (error) throw new Error(error.message);
  if (!data) throw new Error("The change could not be confirmed. Refresh before retrying.");
}

export function cloudTrainingOperations(
  organisationId: string,
  db: ReturnType<typeof getCloudClient>,
): TrainingOperations {
  return {
    async loadSchedule(current) {
      const since = new Date(Date.now() - 120 * 86_400_000).toISOString();
      const rows = await collectVerifiedDashboardPages((from, to) =>
        db
          .from("training_sessions")
          .select("id,team_id,title,starts_at,location,focus,plan,cancelled_at", { count: "exact" })
          .eq("organisation_id", organisationId)
          .gte("starts_at", since)
          .order("starts_at")
          .order("id")
          .range(from, to),
      );
      const marks: Attendance[] = [];
      for (let offset = 0; offset < rows.length; offset += 80) {
        if (!current()) throw new Error("Training request superseded.");
        const ids = rows.slice(offset, offset + 80).map((row) => row.id);
        const batch = await collectVerifiedDashboardPages(async (from, to) => {
          const result = await db
            .from("training_attendance")
            .select("session_id,player_id,status,effort", { count: "exact" })
            .eq("organisation_id", organisationId)
            .in("session_id", ids)
            .order("session_id")
            .order("player_id")
            .range(from, to);
          return {
            ...result,
            data:
              result.data?.map((row) => ({
                ...row,
                id: JSON.stringify([row.session_id, row.player_id]),
              })) ?? null,
          };
        });
        marks.push(...batch);
      }

      return { sessions: rows as unknown as Session[], attendance: marks };
    },
    async loadPlayer(playerId) {
      const [g, f, x] = await Promise.all([
        collectVerifiedDashboardPages((from, to) =>
          db
            .from("player_goals")
            .select("id,player_id,title,detail,target_date,status,progress", { count: "exact" })
            .eq("organisation_id", organisationId)
            .eq("player_id", playerId)
            .order("created_at", { ascending: false })
            .order("id")
            .range(from, to),
        ),
        collectVerifiedDashboardPages((from, to) =>
          db
            .from("player_feedback")
            .select("id,player_id,author_id,kind,body,rating,created_at", { count: "exact" })
            .eq("organisation_id", organisationId)
            .eq("player_id", playerId)
            .order("created_at", { ascending: false })
            .order("id")
            .range(from, to),
        ),
        collectVerifiedDashboardPages((from, to) =>
          db
            .from("fitness_results")
            .select("id,player_id,test,value,recorded_on", { count: "exact" })
            .eq("organisation_id", organisationId)
            .eq("player_id", playerId)
            .order("recorded_on")
            .order("id")
            .range(from, to),
        ),
      ]);

      return { goals: g as Goal[], feedback: f as Feedback[], fitness: x as Fitness[] };
    },
    addSession: (row) =>
      mustReceipt(
        db
          .from("training_sessions")
          .insert({ ...row, organisation_id: organisationId })
          .select("id")
          .single(),
      ),
    mark: (sessionId, playerId, status) =>
      mustReceipt(
        db
          .from("training_attendance")
          .upsert({
            session_id: sessionId,
            organisation_id: organisationId,
            player_id: playerId,
            status,
            updated_at: new Date().toISOString(),
          })
          .select("session_id,player_id,status")
          .single(),
      ),
    cancel: (sessionId) =>
      mustReceipt(
        db
          .from("training_sessions")
          .update({ cancelled_at: new Date().toISOString() })
          .eq("id", sessionId)
          .eq("organisation_id", organisationId)
          .select("id")
          .single(),
      ),
    remove: (sessionId) =>
      mustReceipt(
        db
          .from("training_sessions")
          .delete()
          .eq("id", sessionId)
          .eq("organisation_id", organisationId)
          .select("id")
          .single(),
      ),
    addGoal: (playerId, title, targetDate) =>
      mustReceipt(
        db
          .from("player_goals")
          .insert({
            organisation_id: organisationId,
            player_id: playerId,
            title,
            target_date: targetDate,
          })
          .select("id")
          .single(),
      ),
    progress: (playerId, goal, progress) =>
      mustReceipt(
        db
          .from("player_goals")
          .update({
            progress,
            status: progress === 100 ? "achieved" : goal.status,
            updated_at: new Date().toISOString(),
          })
          .eq("id", goal.id)
          .eq("organisation_id", organisationId)
          .eq("player_id", playerId)
          .select("id")
          .single(),
      ),
    addFeedback: (playerId, kind, body) =>
      mustReceipt(
        db
          .from("player_feedback")
          .insert({ organisation_id: organisationId, player_id: playerId, kind, body })
          .select("id")
          .single(),
      ),
    addFitness: (playerId, test, value) =>
      mustReceipt(
        db
          .from("fitness_results")
          .insert({ organisation_id: organisationId, player_id: playerId, test, value })
          .select("id")
          .single(),
      ),
  };
}
