import { personalMatchdayEvents, personalPublishedPick } from "@/lib/player-matchday";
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

export function MyMatchdayPanel({
  organisationId,
  data,
  club,
  onNavigate,
}: OfficeProps & { onNavigate: (destination: Destination) => void }) {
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
              const pick = personalPublishedPick(event, id, data.selections);
              const booking = data.rideBookings.filter(
                (row) =>
                  row.organisation_id === organisationId &&
                  row.player_id === id &&
                  rides.some((ride) => ride.id === row.ride_id) &&
                  (row.status === "confirmed" || row.status === "requested"),
              );
              return (
                <div key={id} className="office-row flex-wrap">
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
                    {booking.length > 0 && (
                      <Pill>
                        {booking.some((row) => row.status === "confirmed")
                          ? "Lift confirmed"
                          : "Lift requested"}
                      </Pill>
                    )}
                  </div>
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
