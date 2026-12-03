import { availabilitySummary, overlaps, type Availability } from "./club-office.ts";
import type { ClubOfficeData, ClubEvent } from "./club-office-cloud.ts";

const statuses = new Set<string>(["available", "unavailable", "maybe", "waitlist"]);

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
  const answers = new Map<string, Availability>();
  for (const row of data.availability) {
    if (
      sameClub(row) &&
      row.event_id === event.id &&
      eligible.has(row.player_id) &&
      statuses.has(row.status)
    ) {
      answers.set(row.player_id, row.status as Availability);
    }
  }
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
  const start = Date.parse(event.starts_at);
  const otherEvents = new Map(
    data.events
      .filter((other) => {
        if (
          !sameClub(other) ||
          other.id === event.id ||
          other.cancelled_at ||
          !["match", "tournament"].includes(other.kind)
        )
          return false;
        const otherStart = Date.parse(other.starts_at);
        return (
          (Number.isFinite(start) && start === otherStart) ||
          overlaps(
            { startsAt: event.starts_at, endsAt: event.ends_at ?? "" },
            { startsAt: other.starts_at, endsAt: other.ends_at ?? "" },
          )
        );
      })
      .map((other) => [other.id, other]),
  );
  const conflicting = new Set(
    data.selections
      .filter(
        (row) =>
          sameClub(row) &&
          row.slot === "playing" &&
          playing.has(row.player_id) &&
          otherEvents.has(row.event_id),
      )
      .map((row) => row.player_id),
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
    conflicting: [...conflicting],
    outbound: outbound.size,
    inbound: inbound.size,
    overdueLoans: overdueLoans.length,
  };
}
