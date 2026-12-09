/**
 * Match ticket rules. The database (`request_tickets`, `decide_ticket_order`, `check_in_ticket`)
 * is the real check; these mirror it so screens can show the same limits before anyone taps.
 */
import type { PlatformRole } from "./platform";

export type TicketStatus = "pending" | "confirmed" | "rejected" | "cancelled";

/** Owner, club/league admins and the treasurer set up ticket sales and check payments. */
export const ticketManagerRoles: readonly PlatformRole[] = [
  "owner",
  "club_admin",
  "league_admin",
  "treasurer",
];
/** Gate staff can also check tickets in on match day. */
export const ticketGateRoles: readonly PlatformRole[] = [
  ...ticketManagerRoles,
  "team_manager",
  "coach",
];

export const isTicketManager = (role: PlatformRole) => ticketManagerRoles.includes(role);
export const isTicketGate = (role: PlatformRole) => ticketGateRoles.includes(role);

interface OrderLike {
  quantity: number;
  status: string;
  amount_minor?: number | string;
  checked_in_at?: string | null;
}

/** Pending and confirmed orders both hold seats, so nobody can be sold a seat that's waiting on a payment check. */
export function ticketsLeft(capacity: number, orders: OrderLike[]): number {
  const held = orders
    .filter((order) => order.status === "pending" || order.status === "confirmed")
    .reduce((sum, order) => sum + order.quantity, 0);
  return Math.max(0, capacity - held);
}

/** Most tickets one buyer can ask for right now. */
export function mostCanBuy(input: {
  remaining: number;
  maxPerOrder: number;
  alreadyHeld?: number;
}): number {
  return Math.max(0, Math.min(input.remaining, input.maxPerOrder - (input.alreadyHeld ?? 0)));
}

export function listingTotals(capacity: number, orders: OrderLike[]) {
  let sold = 0;
  let waiting = 0;
  let admitted = 0;
  let takenMinor = 0;
  for (const order of orders) {
    if (order.status === "confirmed") {
      sold += order.quantity;
      takenMinor += Number(order.amount_minor ?? 0);
      if (order.checked_in_at) admitted += order.quantity;
    } else if (order.status === "pending") waiting += order.quantity;
  }
  return { sold, waiting, admitted, takenMinor, left: ticketsLeft(capacity, orders) };
}

/** Ticket codes are 10 letters/digits; shown as two groups of five so they're easy to read out at the gate. */
export function formatTicketCode(code: string): string {
  const clean = normaliseTicketCode(code);
  return clean.length === 10 ? `${clean.slice(0, 5)}-${clean.slice(5)}` : clean;
}

export function normaliseTicketCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export const ticketStatusLabel: Record<TicketStatus, string> = {
  pending: "Payment being checked",
  confirmed: "Confirmed",
  rejected: "Payment not found",
  cancelled: "Cancelled",
};

/** Query and display only records already authorised for the selected club. */
export function ticketDeskSearch<T>(
  rows: readonly T[],
  query: string,
  labels: (row: T) => readonly (string | null | undefined)[],
): T[] {
  const normalize = (value: string) => value.normalize("NFKC").toLowerCase().trim();
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    const haystack = normalize(labels(row).filter(Boolean).join(" "));
    return words.every((word) => haystack.includes(word));
  });
}

export function validTicketListingCapacity(capacity: number, maxPerOrder: number): boolean {
  return (
    Number.isSafeInteger(capacity) &&
    capacity >= 1 &&
    capacity <= 100_000 &&
    Number.isSafeInteger(maxPerOrder) &&
    maxPerOrder >= 1 &&
    maxPerOrder <= 20 &&
    maxPerOrder <= capacity
  );
}

export type CheckInResult =
  | { result: "unknown" }
  | {
      result: "admitted" | "already" | "not_valid";
      title: string;
      name: string;
      quantity: number;
      at?: string;
      status?: string;
    };

/** The authoritative RPC must explicitly acknowledge admission; malformed responses are uncertain. */
export function readTicketGateResult(value: unknown): CheckInResult {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Ticket check-in could not be confirmed.");
  const row = value as Record<string, unknown>;
  const result = row["result"];
  if (result === "unknown") return { result };
  if (
    (result !== "admitted" && result !== "already" && result !== "not_valid") ||
    typeof row["title"] !== "string" ||
    row["title"].length > 200 ||
    typeof row["name"] !== "string" ||
    row["name"].length > 200 ||
    typeof row["quantity"] !== "number" ||
    !Number.isSafeInteger(row["quantity"]) ||
    row["quantity"] < 1 ||
    row["quantity"] > 100_000
  )
    throw new Error("Ticket check-in could not be confirmed.");
  const base: Exclude<CheckInResult, { result: "unknown" }> = {
    result,
    title: row["title"],
    name: row["name"],
    quantity: row["quantity"],
  };
  if (result === "already") {
    if (typeof row["at"] !== "string" || !Number.isFinite(Date.parse(row["at"])))
      throw new Error("Previous admission could not be verified.");
    return { ...base, at: row["at"] };
  }
  if (result === "not_valid") {
    const status = row["status"];
    if (status !== "pending" && status !== "rejected" && status !== "cancelled")
      throw new Error("Ticket payment state could not be verified.");
    return { ...base, status };
  }
  return base;
}
