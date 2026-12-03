import { supabase } from "@/integrations/supabase/client";
import type { ClubEvent } from "./club-office-cloud";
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
export async function reviseClubEvent(
  scope: EventScope,
  previous: ClubEvent,
  plan: ClubEventPlan,
) {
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
