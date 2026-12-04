import { supabase } from "@/integrations/supabase/client";
import type { GuardianLink } from "./club-office-cloud";
import { confirmedGuardianLink, validGuardianRelationship } from "./guardian-links";

type Scope = { userId: string; organisationId: string };

async function verifyUser(scope: Scope) {
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== scope.userId)
    throw new Error("Your account changed. Refresh before managing family access.");
}

export async function createGuardianLink(
  scope: Scope,
  input: { playerId: string; memberId: string; relationship: string },
) {
  await verifyUser(scope);
  if (!validGuardianRelationship(input.relationship))
    throw new Error("Choose a valid relationship.");
  const [player, member] = await Promise.all([
    supabase
      .from("players")
      .select("id")
      .eq("organisation_id", scope.organisationId)
      .eq("id", input.playerId)
      .maybeSingle(),
    supabase
      .from("organisation_members")
      .select("user_id,status")
      .eq("organisation_id", scope.organisationId)
      .eq("user_id", input.memberId)
      .maybeSingle(),
  ]);
  if (player.error || !player.data) throw new Error("Choose a player from this club.");
  if (member.error || member.data?.status !== "active")
    throw new Error("The guardian must have an active membership in this club.");
  const expected = {
    organisation_id: scope.organisationId,
    player_id: input.playerId,
    user_id: input.memberId,
    relationship: input.relationship,
  };
  const existing = await supabase
    .from("player_guardians")
    .select("id")
    .eq("organisation_id", expected.organisation_id)
    .eq("player_id", expected.player_id)
    .eq("user_id", expected.user_id)
    .limit(1)
    .maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) throw new Error("This guardian is already linked to the player.");
  await verifyUser(scope);
  const { data, error } = await supabase
    .from("player_guardians")
    .insert(expected)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!confirmedGuardianLink(data, expected))
    throw new Error("Family access could not be confirmed. Refresh before retrying.");
}

export async function removeGuardianLink(scope: Scope, previous: GuardianLink) {
  await verifyUser(scope);
  if (previous.organisation_id !== scope.organisationId)
    throw new Error("This guardian link does not belong to the current club.");
  const { data, error } = await supabase
    .from("player_guardians")
    .delete()
    .eq("id", previous.id)
    .eq("organisation_id", scope.organisationId)
    .eq("player_id", previous.player_id)
    .eq("user_id", previous.user_id)
    .eq("relationship", previous.relationship)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!confirmedGuardianLink(data, previous, previous.id))
    throw new Error("Removal could not be confirmed. Refresh the family register.");
}
