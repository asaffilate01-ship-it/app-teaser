export type TicketWalletStatus = "pending" | "confirmed" | "rejected" | "cancelled";

type WalletRow = {
  id: string;
  startsAt: string;
  status: TicketWalletStatus;
  checkedInAt: string | null;
  code: string | null;
};

export function requireTicketAccount(actual: string | undefined, expected: string): void {
  if (!expected || actual !== expected) throw new Error("Ticket account changed. Please refresh.");
}

/** Reject incomplete, duplicate or malformed ticket lists instead of showing an empty wallet. */
export function verifyTicketWallet(value: unknown): void {
  if (!Array.isArray(value)) throw new Error("Ticket wallet could not be verified.");
  const seen = new Set<string>();
  for (const row of value) {
    if (
      !row ||
      typeof row.id !== "string" ||
      !row.id.trim() ||
      seen.has(row.id) ||
      typeof row.startsAt !== "string" ||
      !Number.isFinite(Date.parse(row.startsAt)) ||
      !["pending", "confirmed", "rejected", "cancelled"].includes(row.status) ||
      (row.checkedInAt !== null &&
        (typeof row.checkedInAt !== "string" || !Number.isFinite(Date.parse(row.checkedInAt))))
    )
      throw new Error("Ticket wallet could not be verified.");
    seen.add(row.id);
  }
}

/** Preserve the existing six-hour match-day window, but never treat used or rejected orders as active. */
export function splitTicketWallet<T extends WalletRow>(rows: readonly T[], checkedAt: number) {
  if (!Number.isFinite(checkedAt)) throw new Error("Ticket check time is unavailable.");
  verifyTicketWallet(rows);
  const active: T[] = [];
  const history: T[] = [];
  for (const row of rows) {
    const current =
      (row.status === "confirmed" || row.status === "pending") &&
      !row.checkedInAt &&
      Date.parse(row.startsAt) > checkedAt - 6 * 3600_000;
    (current ? active : history).push(row);
  }
  active.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  history.sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
  return { active, history };
}

/** Never present an unverified, used, cancelled or rejected code as ready for entry. */
export function entryCode(row: Pick<WalletRow, "status" | "checkedInAt" | "code">): string | null {
  return row.status === "confirmed" &&
    row.checkedInAt === null &&
    typeof row.code === "string" &&
    /^[A-Za-z0-9]{10}$/.test(row.code)
    ? row.code
    : null;
}
