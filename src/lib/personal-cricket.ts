/** Personal statistics from the existing career aggregate, never from sample scores. */
export interface PersonalCareer {
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  wickets: number;
  ballsBowled: number;
  runsConceded: number;
  catches: number;
  stumpings: number;
  runOuts: number;
}

function count(value: unknown): number | null {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : NaN;
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

export function readPersonalCareer(
  row: Record<string, unknown> | undefined,
): PersonalCareer | null {
  if (!row) return null;
  const fields = {
    runs: count(row["runs"]),
    ballsFaced: count(row["balls_faced"]),
    fours: count(row["fours"]),
    sixes: count(row["sixes"]),
    wickets: count(row["wickets"]),
    ballsBowled: count(row["balls_bowled"]),
    runsConceded: count(row["runs_conceded"]),
    catches: count(row["catches"]),
    stumpings: count(row["stumpings"]),
    runOuts: count(row["run_outs"]),
  };
  if (Object.values(fields).some((value) => value === null)) return null;
  return fields as PersonalCareer;
}

export function personalCareerRates(career: PersonalCareer) {
  const divide = (numerator: number, denominator: number) =>
    denominator > 0 ? numerator / denominator : null;
  return {
    battingStrikeRate: divide(career.runs * 100, career.ballsFaced),
    bowlingAverage: divide(career.runsConceded, career.wickets),
    bowlingStrikeRate: divide(career.ballsBowled, career.wickets),
  };
}

export type PersonalAvailability = "available" | "maybe" | "unavailable";

export function personalReplyOpen(
  event: {
    starts_at: string;
    cancelled_at: string | null;
    availability_open: boolean;
    reply_by: string | null;
  },
  now: number,
): boolean {
  const start = Date.parse(event.starts_at);
  const deadline = event.reply_by === null ? start : Date.parse(event.reply_by);
  return (
    Number.isFinite(now) &&
    Number.isFinite(start) &&
    Number.isFinite(deadline) &&
    !event.cancelled_at &&
    event.availability_open &&
    now < start &&
    now < deadline
  );
}

export function confirmedPersonalReply(
  row: {
    organisation_id: string;
    event_id: string;
    player_id: string;
    status: string;
  } | null,
  request: {
    organisationId: string;
    eventId: string;
    playerId: string;
    status: PersonalAvailability;
  },
): boolean {
  return (
    row !== null &&
    row.organisation_id === request.organisationId &&
    row.event_id === request.eventId &&
    row.player_id === request.playerId &&
    (row.status === request.status ||
      (request.status === "available" && row.status === "waitlist"))
  );
}
