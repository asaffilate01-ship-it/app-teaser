export type TravelSeatStatus = "requested" | "confirmed" | "declined" | "cancelled";

export interface TravelSeatKey {
  organisation_id: string;
  ride_id: string;
  player_id: string;
}

export interface TravelSeat extends TravelSeatKey {
  id: string;
  status: string;
  guardian_consent: boolean;
  updated_at: string;
}

export function linkedTravelGuardian(
  links: readonly { organisation_id: string; player_id: string; user_id: string }[],
  organisationId: string,
  playerId: string,
  userId: string,
): boolean {
  return links.some(
    (row) =>
      row.organisation_id === organisationId &&
      row.player_id === playerId &&
      row.user_id === userId,
  );
}

export function seatRequestAllowed(previous: TravelSeat | null): boolean {
  return previous === null || previous.status === "cancelled";
}

export function seatTransitionAllowed(
  previous: string,
  next: Exclude<TravelSeatStatus, "requested">,
): boolean {
  if (next === "cancelled") return previous === "requested" || previous === "confirmed";
  return previous === "requested" && (next === "confirmed" || next === "declined");
}

export function confirmedTravelSeat(
  row: TravelSeat | null,
  key: TravelSeatKey,
  status: TravelSeatStatus,
  guardianConsent: boolean,
  previousId?: string,
): boolean {
  return (
    row !== null &&
    Boolean(row.id) &&
    (previousId === undefined || row.id === previousId) &&
    row.organisation_id === key.organisation_id &&
    row.ride_id === key.ride_id &&
    row.player_id === key.player_id &&
    row.status === status &&
    row.guardian_consent === guardianConsent
  );
}

export function validTravelOffer(input: {
  seats: number;
  direction: string;
  meet_point: string;
  departs_at?: string | null;
}): boolean {
  return (
    Number.isSafeInteger(input.seats) &&
    input.seats >= 1 &&
    input.seats <= 8 &&
    ["both", "to", "from"].includes(input.direction) &&
    input.meet_point.trim().length > 0 &&
    input.meet_point.trim().length <= 160 &&
    (input.departs_at == null || Number.isFinite(Date.parse(input.departs_at)))
  );
}
