import { personalMatchdayEvents, personalPublishedPick } from "@/lib/player-matchday";
import { office } from "@/lib/club-office-cloud";
import { personalCareerRates, personalReplyOpen } from "@/lib/personal-cricket";
import { localPaymentDay } from "@/lib/club-office";
import { buildMatchdayActions } from "@/lib/matchday-actions";
import { PersonalActionBrief } from "./PersonalActionBrief";
import { Empty, OfficeCard, Pill, nameOfPlayer, when, type OfficeProps } from "./ui";

const replyLabels: Record<string, string> = {
  available: "Available",
  maybe: "Maybe",
  unavailable: "Can't make it",
  waitlist: "Waiting list",
};
const pickLabels: Record<string, string> = {
  playing: "Selected to play",
  twelfth: "12th player",
  reserve: "Reserve",
};

type Destination = "events" | "selection" | "travel" | "store" | "fees";
const replyChoices = ["available", "maybe", "unavailable"] as const;

export function MyMatchdayPanel({
  organisationId,
  data,
  club,
  act,
  onNavigate,
  writesDisabled,
}: OfficeProps & {
  onNavigate: (destination: Destination) => void;
  writesDisabled: boolean;
}) {
  const linked = new Set(data.myPlayerIds);
  const players = club.players.filter((player) => linked.has(player.id));
  const own = new Set(players.map((player) => player.id));
  const schedule = personalMatchdayEvents({
    organisationId,
    events: data.events,
    teams: club.teams,
    clubPlayerIds: club.players.map((player) => player.id),
    linkedPlayerIds: [...own],
    now: Date.now(),
  });
  const loans = data.loans.filter(
    (loan) =>
      loan.organisation_id === organisationId && own.has(loan.player_id) && !loan.returned_at,
  );
  const brief = buildMatchdayActions({
    organisationId,
    playerIds: club.players.map((player) => player.id),
    teams: club.teams,
    data,
    now: Date.now(),
    today: localPaymentDay(),
  });
  const actions: { tab: Destination; label: string }[] = [
    { tab: "events", label: "Availability & calendar" },
    { tab: "selection", label: "Team sheets" },
    { tab: "travel", label: "Lifts & travel" },
    { tab: "store", label: "Kit & equipment" },
    { tab: "fees", label: "My fees" },
  ];

  return (
    <div className="space-y-4">
      <OfficeCard
        title="My cricket"
        description="Your personal match-day overview, using the records currently loaded for this club."
      >
        {players.length === 0 ? (
          <Empty>
            Ask your club administrator to link your player or guardian profile to this login.
          </Empty>
        ) : (
          <div className="flex flex-wrap gap-2">
            {players.map((player) => (
              <Pill key={player.id}>{player.name}</Pill>
            ))}
          </div>
        )}
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {actions.map(({ tab, label }) => (
            <button
              key={tab}
              type="button"
              className="action-secondary min-h-11 w-full justify-center"
              onClick={() => onNavigate(tab)}
            >
              {label}
            </button>
          ))}
        </div>
      </OfficeCard>
      {players.length > 0 && (
        <PersonalActionBrief
          actions={brief}
          club={club}
          recordsBusy={writesDisabled}
          onNavigate={onNavigate}
        />
      )}
      {schedule.length === 0 && (
        <Empty>No upcoming events for linked players in the loaded schedule.</Empty>
      )}
      {schedule.slice(0, 8).map(({ event, playerIds }) => {
        const rides = data.rides.filter(
          (ride) =>
            ride.organisation_id === organisationId &&
            ride.event_id === event.id &&
            !ride.cancelled_at,
        );
        return (
          <OfficeCard
            key={event.id}
            title={event.title}
            description={[when(event.starts_at), event.location].filter(Boolean).join(" · ")}
            action={<Pill>{event.kind}</Pill>}
          >
            {event.notes && <p className="office-meta mb-3">{event.notes}</p>}
            {(event.travel_meet_point || event.travel_meet_at) && (
              <p className="office-meta mb-3">
                Meet: {event.travel_meet_point} {when(event.travel_meet_at)}
              </p>
            )}
            {playerIds.map((id) => {
              const reply = data.availability.find(
                (row) =>
                  row.organisation_id === organisationId &&
                  row.event_id === event.id &&
                  row.player_id === id,
              );
              const replyOpen = personalReplyOpen(event, Date.now());
              const pick = personalPublishedPick(event, id, data.selections);
              const booking = data.rideBookings.filter(
                (row) =>
                  row.organisation_id === organisationId &&
                  row.player_id === id &&
                  rides.some((ride) => ride.id === row.ride_id) &&
                  (row.status === "confirmed" || row.status === "requested"),
              );
              return (
                <div key={id} className="space-y-2 border-b border-border py-3 last:border-b-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">{nameOfPlayer(club, id)}</span>
                    <div className="flex flex-wrap gap-1.5">
                      <Pill tone={reply?.status === "available" ? "good" : undefined}>
                        {replyLabels[reply?.status ?? ""] ?? "No reply shown"}
                      </Pill>
                      {(event.kind === "match" || event.kind === "tournament") && (
                        <Pill tone={pick?.slot === "playing" ? "good" : undefined}>
                          {event.selection_published_at
                            ? (pickLabels[pick?.slot ?? ""] ?? "No published pick shown")
                            : "Selection not published"}
                        </Pill>
                      )}
                      {pick?.slot === "playing" && pick.batting_order !== null && (
                        <Pill>Batting {pick.batting_order}</Pill>
                      )}
                      {booking.length > 0 && (
                        <Pill>
                          {booking.some((row) => row.status === "confirmed")
                            ? "Lift confirmed"
                            : "Lift requested"}
                        </Pill>
                      )}
                    </div>
                  </div>
                  {replyOpen ? (
                    <div className="flex flex-wrap gap-2">
                      {replyChoices.map((status) => {
                        const selected =
                          reply?.status === status ||
                          (status === "available" && reply?.status === "waitlist");
                        return (
                          <button
                            key={status}
                            type="button"
                            className="app-chip-button min-h-11"
                            aria-pressed={selected}
                            aria-label={`${nameOfPlayer(club, id)}: ${replyLabels[status]}`}
                            disabled={writesDisabled || selected}
                            onClick={() => {
                              if (writesDisabled || !personalReplyOpen(event, Date.now())) return;
                              void act(
                                () =>
                                  office.answerPersonal({
                                    userId: data.userId,
                                    organisationId,
                                    eventId: event.id,
                                    playerId: id,
                                    status,
                                    previous: reply ?? null,
                                  }),
                                "Reply recorded. Check your updated availability.",
                              );
                            }}
                          >
                            {replyLabels[status]}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="office-meta">Availability replies are closed.</p>
                  )}
                </div>
              );
            })}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="app-chip-button"
                onClick={() => onNavigate("events")}
              >
                View event & update availability
              </button>
              <button
                type="button"
                className="app-chip-button"
                onClick={() => onNavigate("travel")}
              >
                Travel arrangements
              </button>
            </div>
          </OfficeCard>
        );
      })}
      {schedule.length > 8 && (
        <button
          type="button"
          className="action-secondary w-full"
          onClick={() => onNavigate("events")}
        >
          View more events
        </button>
      )}
      {players.length > 0 && (
        <OfficeCard
          title="My career performance"
          description="Recorded career totals available in this club workspace. Missing records are not treated as zero."
        >
          <div className="space-y-4">
            {players.map((player) => {
              const career = player.personalCareer;
              if (!career) {
                return (
                  <div key={player.id} className="space-y-2">
                    <h3 className="font-bold">{player.name}</h3>
                    <Empty>Complete career statistics are not available yet.</Empty>
                  </div>
                );
              }
              const rates = personalCareerRates(career);
              const rate = (value: number | null) => (value === null ? "—" : value.toFixed(2));
              const metrics = [
                ["Runs", career.runs],
                ["Balls faced", career.ballsFaced],
                ["Batting strike rate", rate(rates.battingStrikeRate)],
                ["Fours", career.fours],
                ["Sixes", career.sixes],
                ["Wickets", career.wickets],
                ["Balls bowled", career.ballsBowled],
                ["Runs conceded", career.runsConceded],
                ["Bowling average", rate(rates.bowlingAverage)],
                ["Bowling strike rate", rate(rates.bowlingStrikeRate)],
                ["Catches", career.catches],
                ["Stumpings", career.stumpings],
                ["Run-outs", career.runOuts],
              ] as const;
              return (
                <section key={player.id} className="space-y-3">
                  <h3 className="font-bold">{player.name}</h3>
                  <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {metrics.map(([label, value]) => (
                      <div key={label} className="office-stat">
                        <dt className="office-label">{label}</dt>
                        <dd className="font-bold tabular-nums">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              );
            })}
          </div>
          <p className="office-meta mt-3">
            A dash means the rate is undefined. Batting average needs recorded dismissals, which
            this career aggregate does not provide.
          </p>
        </OfficeCard>
      )}
      {loans.length > 0 && (
        <OfficeCard title="Borrowed kit" description="Outstanding equipment in the loaded records.">
          {loans.map((loan) => (
            <div key={loan.id} className="office-row">
              <div>
                <p className="font-bold">
                  {loan.quantity} ×{" "}
                  {data.items.find((item) => item.id === loan.item_id)?.name ?? "Item"}
                </p>
                <p className="office-meta">{nameOfPlayer(club, loan.player_id)}</p>
              </div>
              <span className="office-meta">
                {loan.due_back_on ? `Due ${loan.due_back_on}` : "No return date shown"}
              </span>
            </div>
          ))}
        </OfficeCard>
      )}
    </div>
  );
}
