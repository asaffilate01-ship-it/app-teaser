import { useState } from "react";
import { useMatchdayClock } from "@/hooks/use-matchday-clock";
import { CalendarDays, Download } from "lucide-react";
import { toast } from "sonner";
import {
  personalMatchdayEvents,
  personalPublishedPick,
  personalScheduleIcs,
  personalScheduleView,
  type PersonalSchedulePeriod,
} from "@/lib/player-matchday";
import { verifiedClubAvailability } from "@/lib/availability-planner";
import type { office } from "@/lib/club-office-cloud";
import { personalCareerRates, personalReplyOpen } from "@/lib/personal-cricket";
import { localPaymentDay } from "@/lib/club-office";
import { buildMatchdayActions } from "@/lib/matchday-actions";
import { PersonalActionBrief } from "./PersonalActionBrief";
import { Empty, OfficeCard, OfficeField, Pill, type OfficeProps } from "./ui";
import { nameOfPlayer, when } from "@/lib/office-format";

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

export type MyMatchdayProps = OfficeProps & {
  onNavigate: (destination: Destination, eventId?: string) => void;
  writesDisabled: boolean;
  allowedDestinations?: readonly Destination[];
};

export function MyMatchdayWorkspace({
  organisationId,
  data,
  club,
  act,
  onNavigate,
  writesDisabled,
  allowedDestinations,
  answerPersonal,
}: MyMatchdayProps & { answerPersonal: typeof office.answerPersonal }) {
  const allows = (destination: Destination) =>
    !allowedDestinations || allowedDestinations.includes(destination);
  const [playerFilter, setPlayerFilter] = useState("");
  const [period, setPeriod] = useState<PersonalSchedulePeriod>(30);
  const [limit, setLimit] = useState(8);
  const linked = new Set(data.myPlayerIds);
  const players = club.players.filter((player) => linked.has(player.id));
  const own = new Set(players.map((player) => player.id));
  const now = useMatchdayClock();
  if (now === null) return <p role="status">Preparing your match-day schedule…</p>;
  const scheduleInput = {
    organisationId,
    events: data.events,
    teams: club.teams,
    clubPlayerIds: club.players.map((player) => player.id),
    linkedPlayerIds: [...own],
    now,
  };
  const schedule = personalScheduleView(
    personalMatchdayEvents(scheduleInput),
    playerFilter,
    now,
    period,
  );
  const verifiedReplies = verifiedClubAvailability(organisationId, data.availability);
  const exportSchedule = () => {
    if (writesDisabled || !schedule.length) return;
    try {
      const result = personalScheduleIcs({
        ...scheduleInput,
        playerId: playerFilter,
        days: period,
        now: Date.now(),
      });
      if (!result.included) {
        toast.error("No events have a valid calendar start time.");
        return;
      }
      const url = URL.createObjectURL(new Blob([result.contents], { type: "text/calendar" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "criclume-my-schedule.ics";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (result.skipped) toast.info(`${result.skipped} duplicate or invalid events were omitted.`);
    } catch {
      toast.error("The schedule could not be exported. Refresh the club office and try again.");
    }
  };
  const loans = data.loans.filter(
    (loan) =>
      loan.organisation_id === organisationId && own.has(loan.player_id) && !loan.returned_at,
  );
  const brief = buildMatchdayActions({
    organisationId,
    playerIds: club.players.map((player) => player.id),
    teams: club.teams,
    data,
    now,
    today: localPaymentDay(new Date(now)),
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
          {actions
            .filter(({ tab }) => allows(tab))
            .map(({ tab, label }) => (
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
          actions={brief.filter((item) => allows(item.destination))}
          club={club}
          recordsBusy={writesDisabled}
          onNavigate={onNavigate}
        />
      )}
      {players.length > 0 && (
        <OfficeCard
          title="My schedule"
          description="Filter upcoming fixtures and training by linked player and date range."
          action={
            <button
              type="button"
              className="action-secondary min-h-11"
              disabled={writesDisabled || !schedule.length}
              onClick={exportSchedule}
            >
              <Download className="size-4" aria-hidden="true" /> Export calendar
            </button>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <OfficeField label="Player">
              <select
                className="scorer-input"
                value={playerFilter}
                onChange={(event) => {
                  setPlayerFilter(event.target.value);
                  setLimit(8);
                }}
              >
                <option value="">All linked players</option>
                {players.map((player) => (
                  <option key={player.id} value={player.id}>
                    {player.name}
                  </option>
                ))}
                {playerFilter && !own.has(playerFilter) && (
                  <option value={playerFilter}>Profile no longer available</option>
                )}
              </select>
            </OfficeField>
            <OfficeField label="Date range">
              <select
                className="scorer-input"
                value={period}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (value === 7 || value === 30 || value === 90) setPeriod(value);
                  setLimit(8);
                }}
              >
                <option value={7}>Next 7 days</option>
                <option value={30}>Next 30 days</option>
                <option value={90}>Next 90 days</option>
              </select>
            </OfficeField>
          </div>
          <p className="office-meta mt-3 flex items-center gap-2" role="status">
            <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
            Showing {Math.min(limit, schedule.length)} of {schedule.length} loaded events
          </p>
          <p className="office-meta mt-2">
            Calendar export includes event titles, times and venues only. It is a one-time snapshot,
            not a live subscription. Your calendar provider may sync imported events.
          </p>
        </OfficeCard>
      )}
      {schedule.length === 0 && <Empty>No upcoming events match this player and date range.</Empty>}
      {schedule.slice(0, limit).map(({ event, playerIds }) => {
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
              const replyRows = data.availability.filter(
                (row) =>
                  row.organisation_id === organisationId &&
                  row.event_id === event.id &&
                  row.player_id === id,
              );
              const reply = replyRows.length === 1 ? replyRows[0] : undefined;
              const replyStatus = verifiedReplies.get(event.id)?.get(id);
              const replyOpen = personalReplyOpen(event, now);
              const ambiguous = replyRows.length > 1;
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
                      <Pill tone={replyStatus === "available" ? "good" : undefined}>
                        {replyLabels[replyStatus ?? ""] ?? "No verified reply"}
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
                  {ambiguous && (
                    <p className="office-meta" role="status">
                      Multiple reply records were loaded. Refresh before changing this reply.
                    </p>
                  )}
                  {replyOpen ? (
                    <div className="flex flex-wrap gap-2">
                      {replyChoices.map((status) => {
                        const selected =
                          replyStatus === status ||
                          (status === "available" && replyStatus === "waitlist");
                        return (
                          <button
                            key={status}
                            type="button"
                            className="app-chip-button min-h-11"
                            aria-pressed={selected}
                            aria-label={`${nameOfPlayer(club, id)}: ${replyLabels[status]}`}
                            disabled={writesDisabled || ambiguous || selected}
                            onClick={() => {
                              if (
                                writesDisabled ||
                                ambiguous ||
                                !personalReplyOpen(event, Date.now())
                              )
                                return;
                              void act(
                                () =>
                                  answerPersonal({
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
              {allows("events") && (
                <button
                  type="button"
                  className="app-chip-button"
                  onClick={() => onNavigate("events", event.id)}
                >
                  View event & update availability
                </button>
              )}
              {allows("selection") &&
                event.selection_published_at &&
                (event.kind === "match" || event.kind === "tournament") && (
                  <button
                    type="button"
                    className="app-chip-button min-h-11"
                    onClick={() => onNavigate("selection", event.id)}
                  >
                    View published team sheet
                  </button>
                )}
              {allows("travel") && (
                <button
                  type="button"
                  className="app-chip-button"
                  onClick={() => onNavigate("travel", event.id)}
                >
                  Travel arrangements
                </button>
              )}
            </div>
          </OfficeCard>
        );
      })}
      {schedule.length > limit && (
        <button
          type="button"
          className="action-secondary w-full"
          onClick={() => setLimit((value) => value + 8)}
        >
          Show more events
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
