/** Payment confirmation uses the recorded payment identity and exact financial fields. */
export interface FeePaymentRequest {
  id: string;
  organisation_id: string;
  charge_id: string;
  amount_minor: number;
  method: string;
  reference: string | null;
}

export function confirmedFeePayment(
  row: FeePaymentRequest | null,
  request: FeePaymentRequest,
): boolean {
  return Boolean(
    row &&
    row.id === request.id &&
    row.organisation_id === request.organisation_id &&
    row.charge_id === request.charge_id &&
    Number(row.amount_minor) === request.amount_minor &&
    row.method === request.method &&
    (row.reference ?? null) === request.reference,
  );
}

/** A waiver releases an outstanding balance; it does not undo money collected. */
export function confirmedFeeWaiver(
  row: {
    id: string;
    organisation_id: string;
    status: string;
    paid_minor: number;
    waived_reason: string | null;
  } | null,
  charge: { id: string; organisation_id: string; paid_minor: number },
  reason: string,
): boolean {
  return Boolean(
    row &&
    row.id === charge.id &&
    row.organisation_id === charge.organisation_id &&
    row.status === "waived" &&
    Number(row.paid_minor) === Number(charge.paid_minor) &&
    row.waived_reason === reason,
  );
}
