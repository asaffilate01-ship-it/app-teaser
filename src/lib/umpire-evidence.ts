/** A successful request with no affected row does not confirm a mutation. */
export function requireUmpireReceipt<T>(data: T): NonNullable<T> {
  if (data == null) throw new Error("Change could not be confirmed. Refresh before retrying.");
  return data;
}

/** Verify the requested payment status without asserting that funds moved. */
export function confirmUmpirePayment(
  row: { id: string; payment_status: string } | null,
  id: string,
  status: string,
): void {
  if (!row || row.id !== id || row.payment_status !== status)
    throw new Error("Payment record could not be verified. Check before retrying.");
}

/** Availability has a composite key rather than an id column. */
export function umpireAvailabilityId(row: { user_id: string; day: string }): string {
  return JSON.stringify([row.user_id, row.day]);
}
