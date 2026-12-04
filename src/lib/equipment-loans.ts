import { availableToLend } from "./club-office.ts";

export type LoanStatus = "out" | "overdue" | "returned";

export function loanStatus(
  loan: { returned_at: string | null; due_back_on: string | null },
  today: string,
): LoanStatus {
  if (loan.returned_at) return "returned";
  return loan.due_back_on && loan.due_back_on < today ? "overdue" : "out";
}

export function equipmentIssue(
  item: { active: boolean; loanable: boolean; stock: number },
  loans: { quantity: number; returnedAt: string | null }[],
  quantity: number,
  due: string | null,
  today: string,
): string | null {
  if (!item.active || !item.loanable) return "Choose an active loanable item.";
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 20)
    return "Choose a whole quantity between 1 and 20.";
  if (quantity > availableToLend(item.stock, loans)) return "Not enough equipment available.";
  if (due !== null) {
    const date = new Date(due + "T00:00:00Z");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(due) ||
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== due ||
      due < today
    )
      return "Choose a valid return date that is not in the past.";
  }
  return null;
}

export function returnCondition(note: string | null): string | null {
  if (note === null || !note.trim() || note.trim().length > 1000) return null;
  return note.trim();
}

type LoanIdentity = {
  id: string;
  organisation_id: string;
  player_id: string;
  item_id: string;
  quantity: number;
};

export function confirmedEquipmentReturn(
  row: (LoanIdentity & { returned_at: string | null; condition_note: string | null }) | null,
  previous: LoanIdentity,
  note: string,
): boolean {
  return (
    row !== null &&
    row.id === previous.id &&
    row.organisation_id === previous.organisation_id &&
    row.player_id === previous.player_id &&
    row.item_id === previous.item_id &&
    row.quantity === previous.quantity &&
    row.returned_at !== null &&
    Number.isFinite(Date.parse(row.returned_at)) &&
    row.condition_note === note
  );
}
