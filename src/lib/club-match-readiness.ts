import { availabilitySummary } from "./club-office.ts";
import { selectionCommitments } from "./squad-cover.ts";
import { verifiedClubAvailability } from "./availability-planner.ts";
import type { ClubOfficeData, ClubEvent } from "./club-office-cloud.ts";

type ReadinessData = Pick<
  ClubOfficeData,
  "events" | "availability" | "selections" | "rides" | "rideBookings" | "loans"
>;

/** Advisory match-day summary, scoped to the loaded club and eligible players. */
export function clubMatchReadiness(
  event: ClubEvent,
  squad: readonly string[],
  data: ReadinessData,
  today: string,
) {
  const eligible = new Set(squad);
  const sameClub = (row: { organisation_id: string }) =>
    row.organisation_id === event.organisation_id;
  const answers =
    verifiedClubAvailability(event.organisation_id, data.availability).get(event.id) ?? new Map();
  const playing = new Set(
    data.selections
      .filter(
        (row) =>
          sameClub(row) &&
          row.event_id === event.id &&
          eligible.has(row.player_id) &&
          row.slot === "playing",
      )
      .map((row) => row.player_id),
  );
  const rides = new Map(
    data.rides
      .filter((row) => sameClub(row) && row.event_id === event.id && !row.cancelled_at)
      .map((row) => [row.id, row]),
  );
  const outbound = new Set<string>();
  const inbound = new Set<string>();
  for (const booking of data.rideBookings) {
    const ride = rides.get(booking.ride_id);
    if (
      !sameClub(booking) ||
      !ride ||
      booking.status !== "confirmed" ||
      !playing.has(booking.player_id)
    )
      continue;
    if (ride.direction === "to" || ride.direction === "both") outbound.add(booking.player_id);
    if (ride.direction === "from" || ride.direction === "both") inbound.add(booking.player_id);
  }
  const commitments = selectionCommitments(event, data.events, data.selections);
  const conflicting = [...playing].filter((id) => commitments.get(id)?.clashes.length);
  const timingUnverified = [...playing].filter((id) => commitments.get(id)?.uncertain.length);
  const publishedClashes = [...playing].filter((id) =>
    commitments
      .get(id)
      ?.details.some((item) => item.timing === "overlap" && item.publication === "published"),
  );
  const draftClashes = [...playing].filter((id) =>
    commitments
      .get(id)
      ?.details.some((item) => item.timing === "overlap" && item.publication === "draft"),
  );
  const unverifiedPublicationClashes = [...playing].filter((id) =>
    commitments
      .get(id)
      ?.details.some((item) => item.timing === "overlap" && item.publication === "unknown"),
  );
  const overdueLoans = data.loans.filter(
    (loan) =>
      sameClub(loan) &&
      playing.has(loan.player_id) &&
      !loan.returned_at &&
      loan.due_back_on !== null &&
      /^\d{4}-\d{2}-\d{2}$/.test(loan.due_back_on) &&
      loan.due_back_on < today,
  );
  return {
    availability: availabilitySummary([...eligible], answers),
    playing: playing.size,
    selectedWithoutYes: [...playing].filter((id) => answers.get(id) !== "available"),
    conflicting,
    timingUnverified,
    publishedClashes,
    draftClashes,
    unverifiedPublicationClashes,
    outbound: outbound.size,
    inbound: inbound.size,
    overdueLoans: overdueLoans.length,
  };
}
