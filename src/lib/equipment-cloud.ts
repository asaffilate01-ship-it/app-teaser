import { supabase } from "@/integrations/supabase/client";
import { localPaymentDay } from "./club-office";
import { verifiedOfficeRows } from "./club-office-load";
import type { EquipmentLoan } from "./club-office-cloud";
import { confirmedEquipmentReturn, equipmentIssue, returnCondition } from "./equipment-loans";

type Scope = { userId: string; organisationId: string };

async function verifyUser(scope: Scope) {
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== scope.userId)
    throw new Error("Your account changed. Refresh before managing equipment.");
}

export async function issueEquipment(
  scope: Scope,
  input: { itemId: string; playerId: string; quantity: number; due: string | null },
) {
  await verifyUser(scope);
  const item = await supabase
    .from("club_items")
    .select("id,active,loanable,stock")
    .eq("organisation_id", scope.organisationId)
    .eq("id", input.itemId)
    .maybeSingle();
  if (item.error || !item.data) throw new Error("The equipment item could not be verified.");
  const player = await supabase
    .from("players")
    .select("id")
    .eq("organisation_id", scope.organisationId)
    .eq("id", input.playerId)
    .maybeSingle();
  if (player.error || !player.data) throw new Error("Choose a player from this club.");
  const active = await verifiedOfficeRows<EquipmentLoan>(scope.organisationId, (from, to) =>
    supabase
      .from("equipment_loans")
      .select("*", { count: "exact" })
      .eq("organisation_id", scope.organisationId)
      .eq("item_id", input.itemId)
      .is("returned_at", null)
      .order("id")
      .range(from, to),
  );
  const issue = equipmentIssue(
    item.data,
    active.map((row) => ({ quantity: row.quantity, returnedAt: row.returned_at })),
    input.quantity,
    input.due,
    localPaymentDay(),
  );
  if (issue) throw new Error(issue);
  await verifyUser(scope);
  const { data, error } = await supabase
    .from("equipment_loans")
    .insert({
      organisation_id: scope.organisationId,
      item_id: input.itemId,
      player_id: input.playerId,
      quantity: input.quantity,
      due_back_on: input.due,
    })
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (
    !data ||
    data.organisation_id !== scope.organisationId ||
    data.item_id !== input.itemId ||
    data.player_id !== input.playerId ||
    data.quantity !== input.quantity ||
    data.due_back_on !== input.due ||
    data.returned_at !== null
  )
    throw new Error("Equipment issue could not be confirmed. Refresh before retrying.");
}

export async function returnEquipment(scope: Scope, previous: EquipmentLoan, condition: string) {
  await verifyUser(scope);
  const note = returnCondition(condition);
  if (!note) throw new Error("Record the condition of the returned equipment.");
  if (previous.organisation_id !== scope.organisationId || previous.returned_at)
    throw new Error("This loan is not outstanding in your club.");
  const { data, error } = await supabase
    .from("equipment_loans")
    .update({ returned_at: new Date().toISOString(), condition_note: note })
    .eq("id", previous.id)
    .eq("organisation_id", scope.organisationId)
    .eq("player_id", previous.player_id)
    .eq("item_id", previous.item_id)
    .eq("quantity", previous.quantity)
    .is("returned_at", null)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!confirmedEquipmentReturn(data, previous, note))
    throw new Error("Return could not be confirmed. Refresh the equipment register.");
}
