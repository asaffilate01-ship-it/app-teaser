import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { friendly } from "./club-office-cloud";
import { collectVerifiedDashboardPages } from "./dashboard-load";
import { readTicketGateResult, type CheckInResult } from "./tickets";
import { requireTicketAccount, verifyTicketWallet } from "./ticket-wallet";
export type { CheckInResult } from "./tickets";

type Tables = Database["public"]["Tables"];
export type TicketListing = Tables["ticket_listings"]["Row"];
export type TicketOrder = Tables["ticket_orders"]["Row"];

export interface PublicTicketListing {
  id: string;
  title: string;
  details: string | null;
  startsAt: string;
  venue: string | null;
  priceMinor: number;
  currency: string;
  maxPerOrder: number;
  remaining: number;
}

export interface MyTicket {
  id: string;
  listingId: string;
  title: string;
  startsAt: string;
  venue: string | null;
  club: string;
  quantity: number;
  amountMinor: number;
  currency: string;
  method: string | null;
  reference: string | null;
  status: "pending" | "confirmed" | "rejected" | "cancelled";
  code: string | null;
  checkedInAt: string | null;
  note: string | null;
  createdAt: string;
}

export interface TicketPaymentOption {
  method: string;
  account_title: string;
  account_number: string;
  instructions: string | null;
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(friendly(error.message));
}

export async function loadTicketDesk(
  organisationId: string,
): Promise<{ listings: TicketListing[]; orders: TicketOrder[] }> {
  const [listings, orders] = await Promise.all([
    collectVerifiedDashboardPages<TicketListing>((from, to) =>
      supabase
        .from("ticket_listings")
        .select("*", { count: "exact" })
        .eq("organisation_id", organisationId)
        .order("starts_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    collectVerifiedDashboardPages<TicketOrder>((from, to) =>
      supabase
        .from("ticket_orders")
        .select("*", { count: "exact" })
        .eq("organisation_id", organisationId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
  ]);
  const listingIds = new Set(listings.map((listing) => listing.id));
  if (
    listings.some((listing) => listing.organisation_id !== organisationId) ||
    orders.some(
      (order) => order.organisation_id !== organisationId || !listingIds.has(order.listing_id),
    )
  )
    throw new Error("Ticket records changed or could not be verified. Refresh the ticket office.");
  return { listings, orders };
}

export const ticketDesk = {
  async addListing(input: Tables["ticket_listings"]["Insert"]) {
    fail((await supabase.from("ticket_listings").insert(input).select("id").single()).error);
  },
  async updateListing(id: string, patch: Tables["ticket_listings"]["Update"]) {
    fail(
      (await supabase.from("ticket_listings").update(patch).eq("id", id).select("id").single())
        .error,
    );
  },
  async decide(orderId: string, confirm: boolean, note = "") {
    fail(
      (
        await supabase.rpc("decide_ticket_order", {
          p_order: orderId,
          p_confirm: confirm,
          p_note: note,
        })
      ).error,
    );
  },
  async cancel(orderId: string) {
    fail((await supabase.rpc("cancel_ticket_order", { p_order: orderId })).error);
  },
  async checkIn(organisationId: string, code: string): Promise<CheckInResult> {
    const { data, error } = await supabase.rpc("check_in_ticket", {
      p_org: organisationId,
      p_code: code,
    });
    fail(error);
    return readTicketGateResult(data);
  },
};

export async function loadMyTickets(expectedAccountId?: string): Promise<MyTicket[]> {
  const before = await supabase.auth.getUser();
  if (before.error || !before.data.user) throw new Error("Sign in to view your tickets.");
  const accountId = expectedAccountId ?? before.data.user.id;
  requireTicketAccount(before.data.user.id, accountId);
  const { data, error } = await supabase.rpc("my_tickets");
  fail(error);
  const after = await supabase.auth.getUser();
  if (after.error) throw new Error("Ticket account could not be verified. Please refresh.");
  requireTicketAccount(after.data.user?.id, accountId);
  verifyTicketWallet(data);
  return data as unknown as MyTicket[];
}

export async function loadTicketPaymentOptions(listingId: string): Promise<TicketPaymentOption[]> {
  const { data, error } = await supabase.rpc("ticket_payment_options", { p_listing: listingId });
  fail(error);
  return (data ?? []) as TicketPaymentOption[];
}

export async function requestTickets(input: {
  listingId: string;
  quantity: number;
  name: string;
  phone: string;
  method: string;
  reference: string;
}) {
  const { data, error } = await supabase.rpc("request_tickets", {
    p_listing: input.listingId,
    p_quantity: input.quantity,
    p_name: input.name,
    p_phone: input.phone,
    p_method: input.method,
    p_reference: input.reference,
  });
  fail(error);
  return data as unknown as { id: string; status: string; code: string | null };
}

export async function fetchClubTickets(slug: string): Promise<PublicTicketListing[]> {
  const { data, error } = await supabase.rpc("get_club_tickets", { p_slug: slug });
  fail(error);
  return ((data as unknown as { listings?: PublicTicketListing[] } | null)?.listings ?? []).map(
    (row) => ({ ...row, priceMinor: Number(row.priceMinor), remaining: Number(row.remaining) }),
  );
}
