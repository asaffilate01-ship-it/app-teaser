import { supabase } from "@/integrations/supabase/client";
import type { AvailabilityRow, ClubEvent, SelectionRow } from "./club-office-cloud";
import { verifiedOfficeRelatedRows } from "./club-office-load";
import { verifiedClubAvailability } from "./availability-planner";
import {
  confirmedTeamSheetPublication,
  sameReviewedTeamSheet,
  teamSheetPublicationIssues,
} from "./team-sheet";
import { confirmedEventPlan, eventPlanIssue, type ClubEventPlan } from "./club-event-plan";

type EventScope = { userId: string; organisationId: string };

async function verifyEventUser(scope: EventScope) {
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== scope.userId)
    throw new Error("Your account changed. Refresh before managing the event.");
}

export async function createClubEvent(
  scope: EventScope,
  plan: ClubEventPlan & { kind: string; team_id: string | null; squad_cap: number | null },
) {
  await verifyEventUser(scope);
  const issue = eventPlanIssue(plan);
  if (issue) throw new Error(issue);
  if (
    plan.squad_cap !== null &&
    (!Number.isSafeInteger(plan.squad_cap) || plan.squad_cap < 1 || plan.squad_cap > 200)
  )
    throw new Error("Choose a capacity between 1 and 200.");
  const { data, error } = await supabase
    .from("club_events")
    .insert({ ...plan, organisation_id: scope.organisationId })
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (
    !confirmedEventPlan(data, scope.organisationId, plan) ||
    data?.kind !== plan.kind ||
    data.team_id !== plan.team_id ||
    data.squad_cap !== plan.squad_cap
  )
    throw new Error("Event creation could not be confirmed. Refresh before retrying.");
}

/** Update only the exact event version the organiser opened. */
export async function reviseClubEvent(scope: EventScope, previous: ClubEvent, plan: ClubEventPlan) {
  await verifyEventUser(scope);
  if (
    previous.organisation_id !== scope.organisationId ||
    previous.cancelled_at ||
    previous.match_id
  )
    throw new Error("Open the fixture workspace for linked matches or refresh this event.");
  const issue = eventPlanIssue(plan);
  if (issue) throw new Error(issue);
  const { data, error } = await supabase
    .from("club_events")
    .update(plan)
    .eq("id", previous.id)
    .eq("organisation_id", scope.organisationId)
    .eq("updated_at", previous.updated_at)
    .is("cancelled_at", null)
    .is("match_id", null)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!confirmedEventPlan(data, scope.organisationId, plan, previous.id))
    throw new Error("Event changed or the update could not be confirmed. Refresh and review.");
}

export async function changeClubEventStatus(
  scope: EventScope,
  previous: ClubEvent,
  action: "cancel" | "toggle-replies",
) {
  await verifyEventUser(scope);
  if (previous.organisation_id !== scope.organisationId || previous.cancelled_at)
    throw new Error("This event is no longer active in your club.");
  const patch =
    action === "cancel"
      ? { cancelled_at: new Date().toISOString(), availability_open: false }
      : { availability_open: !previous.availability_open };
  const { data, error } = await supabase
    .from("club_events")
    .update(patch)
    .eq("id", previous.id)
    .eq("organisation_id", scope.organisationId)
    .eq("updated_at", previous.updated_at)
    .eq("availability_open", previous.availability_open)
    .is("cancelled_at", null)
    .select("id,organisation_id,availability_open,cancelled_at")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (
    !data ||
    data.id !== previous.id ||
    data.organisation_id !== scope.organisationId ||
    data.availability_open !== patch.availability_open ||
    (action === "cancel" ? !data.cancelled_at : data.cancelled_at !== null)
  )
    throw new Error("The event status could not be confirmed. Refresh before retrying.");
}

/** Confirm the event version and review a fresh lineup before a publication write.
 * The lineup read and event update are separate requests; this is not an atomic roster transaction. */
export async function changeTeamSheetPublication(
  scope: EventScope,
  previous: ClubEvent,
  review: {
    picks: readonly SelectionRow[];
    availability: readonly AvailabilityRow[];
    eligiblePlayerIds: readonly string[];
    sideSize: number;
  },
) {
  await verifyEventUser(scope);
  if (
    previous.organisation_id !== scope.organisationId ||
    previous.cancelled_at ||
    !["match", "tournament"].includes(previous.kind)
  )
    throw new Error("This team sheet is no longer available in the current club.");
  const publishing = previous.selection_published_at === null;
  if (publishing) {
    const issues = teamSheetPublicationIssues(
      review.picks,
      review.eligiblePlayerIds,
      review.sideSize,
    );
    if (issues.length) throw new Error(issues.join(" "));
    const org = scope.organisationId;
    const [picks, replies] = await Promise.all([
      verifiedOfficeRelatedRows<SelectionRow>(
        org,
        [previous.id],
        (row) => row.event_id,
        (ids, from, to) =>
          supabase
            .from("event_selections")
            .select("*", { count: "exact" })
            .eq("organisation_id", org)
            .in("event_id", ids)
            .order("id")
            .range(from, to),
      ),
      verifiedOfficeRelatedRows<AvailabilityRow>(
        org,
        [previous.id],
        (row) => row.event_id,
        (ids, from, to) =>
          supabase
            .from("event_availability")
            .select("*", { count: "exact" })
            .eq("organisation_id", org)
            .in("event_id", ids)
            .order("id")
            .range(from, to),
      ),
    ]);
    const oldAnswers = verifiedClubAvailability(org, review.availability).get(previous.id);
    const newAnswers = verifiedClubAvailability(org, replies).get(previous.id);
    if (
      !sameReviewedTeamSheet(review.picks, picks) ||
      picks.some((pick) => oldAnswers?.get(pick.player_id) !== newAnswers?.get(pick.player_id))
    )
      throw new Error("The lineup or availability changed. Refresh and review before publishing.");
  }
  const publishedAt = publishing ? new Date().toISOString() : null;
  let query = supabase
    .from("club_events")
    .update({ selection_published_at: publishedAt })
    .eq("id", previous.id)
    .eq("organisation_id", scope.organisationId)
    .eq("updated_at", previous.updated_at)
    .is("cancelled_at", null);
  query = publishing
    ? query.is("selection_published_at", null)
    : query.eq("selection_published_at", previous.selection_published_at!);
  const { data, error } = await query
    .select("id,organisation_id,cancelled_at,selection_published_at")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!confirmedTeamSheetPublication(data, previous, publishedAt))
    throw new Error("Publication could not be confirmed. Refresh the team sheet before retrying.");
}
