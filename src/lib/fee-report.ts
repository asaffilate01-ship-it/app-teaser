import { currencyDigits, isOverdue, maxPayment, type ChargeLike } from "./club-office.ts";
import { toCsv } from "./stats-export.ts";

export type FeeReportFilter = "all" | "owed" | "overdue" | "paid" | "waived";

export interface FeeReportRow extends ChargeLike {
  id: string;
  playerName: string;
  description: string;
}

export function filterFeeReport(
  rows: readonly FeeReportRow[],
  filter: FeeReportFilter,
  currency: string,
  search: string,
  today: string,
): FeeReportRow[] {
  const query = search.trim().toLowerCase();
  return rows.filter((row) => {
    if (currency && row.currency !== currency) return false;
    if (filter === "owed" && row.status !== "due" && row.status !== "part_paid") return false;
    if (filter === "overdue" && !isOverdue(row, today)) return false;
    if (filter === "paid" && row.status !== "paid") return false;
    if (filter === "waived" && row.status !== "waived") return false;
    return !query || `${row.playerName} ${row.description}`.toLowerCase().includes(query);
  });
}

function major(minor: number, currency: string): string {
  if (!Number.isSafeInteger(minor) || minor < 0) return "";
  const digits = currencyDigits(currency);
  const text = String(minor).padStart(digits + 1, "0");
  return digits ? `${text.slice(0, -digits)}.${text.slice(-digits)}` : text;
}

/** Text fields are never formulas, including formula prefixes hidden behind whitespace. */
function reportText(value: string): string {
  return /^[\s\uFEFF]*[=+\-@]/u.test(value) ? `'${value}` : value;
}

export function feeReportCsv(rows: readonly FeeReportRow[]): string {
  return toCsv([
    ["Player", "Fee", "Currency", "Billed", "Collected", "Outstanding", "Status", "Due date"],
    ...rows.map((row) => [
      reportText(row.playerName),
      reportText(row.description),
      row.currency,
      major(row.amountMinor, row.currency),
      major(row.paidMinor, row.currency),
      Number.isSafeInteger(row.amountMinor) &&
      row.amountMinor >= 0 &&
      Number.isSafeInteger(row.paidMinor) &&
      row.paidMinor >= 0
        ? major(maxPayment(row), row.currency)
        : "",
      row.status,
      row.dueOn ?? "",
    ]),
  ]);
}
