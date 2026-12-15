import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { collectVerifiedDashboardPages, dashboardIdBatchSize } from "@/lib/dashboard-load";
import {
  confirmUmpirePayment,
  requireUmpireReceipt,
  umpireAvailabilityId,
} from "@/lib/umpire-evidence";
import { defaultPanelRules, type AvailabilityStatus, type PanelRules } from "@/lib/umpires";
import { verifyOfficialWorkspace } from "@/lib/official-workspace";

type Tables = Database["public"]["Tables"];
export type UmpireRow = Tables["umpires"]["Row"];
export type UmpireInsert = Tables["umpires"]["Insert"];
export type AppointmentRow = Tables["umpire_appointments"]["Row"];
export type AppointmentInsert = Tables["umpire_appointments"]["Insert"];
export type AvailabilityRow = Tables["umpire_availability"]["Row"];
export type PanelRulesRow = Tables["umpire_panel_settings"]["Row"];

function check(result: { error: { message: string } | null }) {
  if (result.error) throw new Error(friendlyUmpire(result.error.message));
}

/** A zero-row write is not evidence of an accepted change. */
function receipt<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  check(result);
  return requireUmpireReceipt(result.data);
}

async function signedInUmpireAccount(): Promise<string> {
  const auth = await supabase.auth.getUser();
  if (auth.error || !auth.data.user) throw new Error("Sign in again to verify umpire records.");
  return auth.data.user.id;
}

export async function requireSameUmpireAccount(userId: string) {
  if ((await signedInUmpireAccount()) !== userId)
    throw new Error("Account changed. Refresh the umpire workspace.");
}

export function friendlyUmpire(message: string): string {
  if (/row-level security|permission denied/i.test(message)) return "Your role doesn't allow that.";
  if (/umpire_appointments_one_per_fixture/i.test(message))
    return "That umpire is already on this match.";
  if (/umpires_org_email|umpires_org_user/i.test(message))
    return "That umpire is already on the panel.";
  if (/violates check constraint/i.test(message))
    return "Check the details — something is too long or not allowed.";
  return message.replace(/^.*?ERROR:\s*/i, "");
}

export function rulesFrom(row: Partial<PanelRulesRow> | null | undefined): PanelRules {
  if (!row) return defaultPanelRules;
  return {
    requires_qualification: Boolean(row.requires_qualification),
    requires_safeguarding: row.requires_safeguarding ?? true,
    requires_first_aid: Boolean(row.requires_first_aid),
    requires_kit: Boolean(row.requires_kit),
    default_pay_basis: row.default_pay_basis === "voluntary" ? "voluntary" : "paid",
    default_fee_minor: row.default_fee_minor ?? 0,
    travel_rate_minor: row.travel_rate_minor ?? 0,
    currency: row.currency ?? "GBP",
    guidance: row.guidance ?? null,
  };
}

export interface UmpirePanelData {
  rules: PanelRules;
  hasRules: boolean;
  umpires: UmpireRow[];
  appointments: AppointmentRow[];
  availability: AvailabilityRow[];
}

/** Everything the Umpires tab needs. Row-level security limits it to managers and treasurers. */
export async function loadUmpirePanel(organisationId: string): Promise<UmpirePanelData> {
  const account = await signedInUmpireAccount();
  const since = new Date(Date.now() - 400 * 86_400_000).toISOString();
  const [rules, umpires, appointments] = await Promise.all([
    supabase
      .from("umpire_panel_settings")
      .select("*")
      .eq("organisation_id", organisationId)
      .maybeSingle(),
    collectVerifiedDashboardPages((from, to) =>
      supabase
        .from("umpires")
        .select("*", { count: "exact" })
        .eq("organisation_id", organisationId)
        .order("display_name")
        .order("id")
        .range(from, to),
    ),
    collectVerifiedDashboardPages((from, to) =>
      supabase
        .from("umpire_appointments")
        .select("*", { count: "exact" })
        .eq("organisation_id", organisationId)
        .gte("starts_at", since)
        .order("starts_at")
        .order("id")
        .range(from, to),
    ),
  ]);
  check(rules);
  const userIds = [
    ...new Set(umpires.map((row) => row.user_id).filter((id): id is string => Boolean(id))),
  ];
  const availability: AvailabilityRow[] = [];
  const today = new Date().toISOString().slice(0, 10);
  for (let offset = 0; offset < userIds.length; offset += dashboardIdBatchSize) {
    const ids = userIds.slice(offset, offset + dashboardIdBatchSize);
    const batch = await collectVerifiedDashboardPages(async (from, to) => {
      const result = await supabase
        .from("umpire_availability")
        .select("*", { count: "exact" })
        .in("user_id", ids)
        .gte("day", today)
        .order("user_id")
        .order("day")
        .range(from, to);
      return {
        ...result,
        data: result.data?.map((row) => ({ ...row, id: umpireAvailabilityId(row) })) ?? null,
      };
    });
    availability.push(...batch);
  }
  await requireSameUmpireAccount(account);
  return {
    rules: rulesFrom(rules.data),
    hasRules: Boolean(rules.data),
    umpires,
    appointments,
    availability,
  };
}

export const umpireOffice = {
  async saveRules(organisationId: string, rules: PanelRules) {
    const result = receipt(
      await supabase
        .from("umpire_panel_settings")
        .upsert(
          { organisation_id: organisationId, ...rules, guidance: rules.guidance?.trim() || null },
          { onConflict: "organisation_id" },
        )
        .select("organisation_id")
        .single(),
    );
    if (result.organisation_id !== organisationId) throw new Error("Panel rules not confirmed.");
  },
  async addUmpire(input: UmpireInsert) {
    receipt(await supabase.from("umpires").insert(input).select("id").single());
  },
  async updateUmpire(id: string, patch: Tables["umpires"]["Update"]) {
    const result = receipt(
      await supabase.from("umpires").update(patch).eq("id", id).select("id").single(),
    );
    if (result.id !== id) throw new Error("Umpire change not confirmed.");
  },
  async appoint(input: AppointmentInsert) {
    receipt(await supabase.from("umpire_appointments").insert(input).select("id").single());
  },
  async updateAppointment(id: string, patch: Tables["umpire_appointments"]["Update"]) {
    const result = receipt(
      await supabase.from("umpire_appointments").update(patch).eq("id", id).select("id").single(),
    );
    if (result.id !== id) throw new Error("Appointment change not confirmed.");
  },
  async removeAppointment(id: string) {
    const result = receipt(
      await supabase.from("umpire_appointments").delete().eq("id", id).select("id").single(),
    );
    if (result.id !== id) throw new Error("Appointment removal not confirmed.");
  },
  async setPayment(
    id: string,
    status: "due" | "approved" | "paid",
    reference?: string,
    paidOn?: string,
  ) {
    check(
      await supabase.rpc("set_umpire_payment", {
        p_id: id,
        p_status: status,
        p_reference: reference ?? "",
        ...(paidOn ? { p_paid_on: paidOn } : {}),
      }),
    );
    const recorded = receipt(
      await supabase.from("umpire_appointments").select("id,payment_status").eq("id", id).single(),
    );
    confirmUmpirePayment(recorded, id, status);
  },
};

export interface MyPanel {
  umpire: UmpireRow;
  organisation: { id: string; name: string; kind: string };
  rules: PanelRules;
  guidance: string | null;
}

export interface MyUmpireData {
  userId: string;
  panels: MyPanel[];
  appointments: AppointmentRow[];
  availability: AvailabilityRow[];
}

/** The signed-in umpire's own panels, appointments and availability (links new panels by email first). */
export async function loadMyUmpireWork(expectedAccountId?: string): Promise<MyUmpireData> {
  const userId = await signedInUmpireAccount();
  if (expectedAccountId !== undefined && userId !== expectedAccountId)
    throw new Error("Account changed. Refresh the umpire workspace.");
  check(await supabase.rpc("link_my_umpire_profiles"));
  await requireSameUmpireAccount(userId);
  const panels = await supabase.rpc("my_umpire_panels");
  check(panels);
  if (!Array.isArray(panels.data)) throw new Error("Umpire panels could not be verified.");
  const list = (
    panels.data as unknown as {
      umpire: UmpireRow;
      organisation: MyPanel["organisation"];
      rules: PanelRulesRow | null;
    }[]
  ).map((row) => ({
    umpire: row.umpire,
    organisation: row.organisation,
    rules: rulesFrom(row.rules),
    guidance: row.rules?.guidance ?? null,
  }));
  verifyOfficialWorkspace(userId, list, [], []);
  const umpireIds = list.map((row) => row.umpire.id);
  const since = new Date(Date.now() - 400 * 86_400_000).toISOString();
  const today = new Date().toISOString().slice(0, 10);
  const appointments: AppointmentRow[] = [];
  for (let offset = 0; offset < umpireIds.length; offset += dashboardIdBatchSize) {
    const ids = umpireIds.slice(offset, offset + dashboardIdBatchSize);
    const batch = await collectVerifiedDashboardPages((from, to) =>
      supabase
        .from("umpire_appointments")
        .select("*", { count: "exact" })
        .in("umpire_id", ids)
        .gte("starts_at", since)
        .order("starts_at")
        .order("id")
        .range(from, to),
    );
    appointments.push(...batch);
  }
  const availability = await collectVerifiedDashboardPages(async (from, to) => {
    const result = await supabase
      .from("umpire_availability")
      .select("*", { count: "exact" })
      .eq("user_id", userId)
      .gte("day", today)
      .order("day")
      .range(from, to);
    return {
      ...result,
      data: result.data?.map((row) => ({ ...row, id: umpireAvailabilityId(row) })) ?? null,
    };
  });
  await requireSameUmpireAccount(userId);
  verifyOfficialWorkspace(userId, list, appointments, availability);
  return {
    userId,
    panels: list,
    appointments: appointments.sort(
      (a, b) => a.starts_at.localeCompare(b.starts_at) || a.id.localeCompare(b.id),
    ),
    availability,
  };
}

export const umpireSelf = {
  async respond(id: string, accept: boolean, note: string) {
    check(
      await supabase.rpc("respond_umpire_appointment", {
        p_id: id,
        p_accept: accept,
        p_note: note,
      }),
    );
  },
  async claim(id: string, km: number | null, amountMinor: number, note: string) {
    check(
      await supabase.rpc("claim_umpire_expenses", {
        p_id: id,
        p_km: km as number,
        p_amount_minor: amountMinor,
        p_note: note,
      }),
    );
  },
  async setDay(userId: string, day: string, status: AvailabilityStatus | null) {
    if (status === null) {
      check(
        await supabase.from("umpire_availability").delete().eq("user_id", userId).eq("day", day),
      );
      return;
    }
    check(
      await supabase
        .from("umpire_availability")
        .upsert({ user_id: userId, day, status }, { onConflict: "user_id,day" }),
    );
  },
  async updateDetails(umpireId: string, phone: string, homeArea: string, maxKm: number | null) {
    check(
      await supabase.rpc("update_my_umpire_details", {
        p_umpire_id: umpireId,
        p_phone: phone,
        p_home_area: homeArea,
        p_max_travel_km: maxKm as number,
      }),
    );
  },
};
