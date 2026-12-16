import { useState, type FormEvent } from "react";
import { useMatchdayClock } from "@/hooks/use-matchday-clock";
import {
  clubUpcomingEvents,
  filterClubEvents,
  focusedClubEvents,
} from "@/lib/club-calendar-navigation";
import { BellRing, CalendarCheck, CalendarPlus } from "lucide-react";
import { toast } from "sonner";
import { can } from "@/lib/platform";
import {
  availabilitySummary,
  eventIcs,
  eventSquad,
  repliesClosed,
  type Availability,
} from "@/lib/club-office";
import { office, type ClubEvent } from "@/lib/club-office-cloud";
import { changeClubEventStatus, createClubEvent } from "@/lib/club-event-cloud";
import { eventPlanIssue } from "@/lib/club-event-plan";
import { buildCricLumeEventDraft, draftEventTitle } from "@/lib/criclume-event-draft";
import { personalReplyOpen } from "@/lib/personal-cricket";
import { verifiedClubAvailability } from "@/lib/availability-planner";
import { EditClubEvent } from "./EditClubEvent";
import { remindNow } from "@/lib/office-reminder-actions";
import { Empty, OfficeCard, OfficeField, Pill, type OfficeProps } from "./ui";
import { fromLocal, nameOfPlayer, when } from "@/lib/office-format";

const kinds = [
  ["match", "Match"],
  ["training", "Training / nets"],
  ["tournament", "Tournament"],
  ["social", "Social"],
  ["meeting", "Meeting"],
  ["other", "Other"],
] as const;

const answerLabels: Record<Availability, string> = {
  available: "Available",
  maybe: "Maybe",
  unavailable: "Can't make it",
  waitlist: "Waiting list",
};
const choices = ["available", "maybe", "unavailable"] as const;

function addToCalendar(event: ClubEvent) {
  let contents: string;
  try {
    contents = eventIcs({
      id: event.id,
      title: event.title,
      starts_at: event.starts_at,
      ends_at: event.ends_at,
      location: event.location,
    });
  } catch {
    toast.error("This event needs a valid start time before export.");
    return;
  }
  const url = URL.createObjectURL(new Blob([contents], { type: "text/calendar" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${event.title.replace(/[^\w-]+/g, "-").slice(0, 60)}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadEventPlanrDraft(event: ClubEvent, organisationId: string, manager: boolean) {
  const draft = buildCricLumeEventDraft(event, organisationId, manager);
  if (!draft) return void toast.error("This event is not eligible for a planning draft.");
  const description = [
    "Review your local EventPlanr UK draft:",
    draftEventTitle(draft.eventKind),
    "Start (UTC): " + draft.startsAt,
    "End (UTC): " + (draft.endsAt ?? "Not set"),
    "No club name, players, contacts, venue, notes or payment details are included.",
    "Download only? Nothing is sent or booked.",
  ].join("\n");
  if (!window.confirm(description)) return;
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(draft, null, 2) + "\n"], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "criclume-eventplanr-draft.json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function squadFor(event: ClubEvent, club: OfficeProps["club"]): string[] {
  return eventSquad(
    event.team_id,
    club.teams,
    club.players.map((player) => player.id),
  );
}

export function EventsPanel(
  props: OfficeProps & { writesDisabled: boolean; initialEventId?: string | undefined },
) {
  const { data, club, role, organisationId, act, writesDisabled } = props;
  const manager = can(role, "events.manage");
  const now = useMatchdayClock();
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [teamId, setTeamId] = useState("");
  const [limit, setLimit] = useState(12);
  const [focus, setFocus] = useState(props.initialEventId ?? "");
  const events = now === null ? [] : clubUpcomingEvents(data.events, organisationId, now);
  const focused = focusedClubEvents(events, focus);
  const shown = filterClubEvents(
    focused,
    { query: search, kind, teamId },
    (id) => club.teams.find((team) => team.id === id)?.name ?? "Team",
  );
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const scope = { userId: data.userId, organisationId };
  const verifiedReplies = verifiedClubAvailability(organisationId, data.availability);
  return (
    <div className="space-y-4">
      {manager && <NewEvent {...props} />}
      <OfficeCard
        title="Find club events"
        description="Browse the loaded upcoming calendar by team, event type or venue."
      >
        {focus && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
            <p role="status" className="min-w-0 text-sm">
              {now === null
                ? "Checking selected event…"
                : focused.length === 1
                  ? `Selected event: ${focused[0]!.title}`
                  : "Selected event is no longer available."}
            </p>
            <button
              type="button"
              className="action-secondary min-h-11"
              onClick={() => {
                setFocus("");
                setSearch("");
                setKind("");
                setTeamId("");
                setLimit(12);
              }}
            >
              Show all events
            </button>
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <OfficeField label="Search events">
            <input
              type="search"
              className="scorer-input min-h-11 w-full"
              value={search}
              placeholder="Event, team or venue"
              onChange={(event) => {
                setSearch(event.target.value);
                setLimit(12);
              }}
            />
          </OfficeField>
          <OfficeField label="Event type">
            <select
              className="scorer-input min-h-11 w-full"
              value={kind}
              onChange={(event) => {
                setKind(event.target.value);
                setLimit(12);
              }}
            >
              <option value="">All event types</option>
              {kinds.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </OfficeField>
          <OfficeField label="Team">
            <select
              className="scorer-input min-h-11 w-full"
              value={teamId}
              onChange={(event) => {
                setTeamId(event.target.value);
                setLimit(12);
              }}
            >
              <option value="">All teams</option>
              <option value="whole">Whole club</option>
              {club.teams
                .filter((team) => !team.external)
                .map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
            </select>
          </OfficeField>
        </div>
        <p role="status" className="mt-3 office-meta">
          {now === null
            ? "Checking calendar…"
            : `Showing ${Math.min(limit, shown.length)} of ${shown.length} matching events`}
        </p>
      </OfficeCard>
      {now !== null && events.length === 0 && (
        <Empty>No upcoming events yet.{manager ? " Add the first one above." : ""}</Empty>
      )}
      {now !== null && events.length > 0 && shown.length === 0 && (
        <Empty>No events match these filters.</Empty>
      )}
      {now !== null &&
        shown.slice(0, limit).map((event) => {
          const squad = squadFor(event, club);
          const answers = verifiedReplies.get(event.id) ?? new Map<string, Availability>();
          const summary = availabilitySummary(squad, answers);
          const mine = data.myPlayerIds.filter((id) => squad.includes(id));
          const team = club.teams.find((item) => item.id === event.team_id);
          const closed = !personalReplyOpen(event, now);
          return (
            <OfficeCard
              key={event.id}
              title={event.title}
              description={[when(event.starts_at), event.location, team?.name]
                .filter(Boolean)
                .join(" · ")}
              action={
                <Pill>{kinds.find(([value]) => value === event.kind)?.[1] ?? event.kind}</Pill>
              }
            >
              {event.notes && <p className="office-meta mb-3">{event.notes}</p>}
              {manager && editing === event.id && !event.match_id && (
                <EditClubEvent
                  key={event.id}
                  {...props}
                  event={event}
                  onClose={() => setEditing(null)}
                />
              )}
              {manager && event.team_id && squad.length === 0 && (
                <p role="status" className="mb-3 text-sm text-amber-200">
                  No eligible players in this team. Check its roster before collecting availability.
                </p>
              )}
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                {event.reply_by && (
                  <Pill tone={repliesClosed(event.reply_by, now) ? "bad" : "warn"}>
                    Reply by {when(event.reply_by)}
                  </Pill>
                )}
                {event.squad_cap && (
                  <Pill>
                    {summary.available}/{event.squad_cap} places
                    {summary.waitlist ? ` · ${summary.waitlist} waiting` : ""}
                  </Pill>
                )}
                <button
                  type="button"
                  className="app-chip-button"
                  disabled={writesDisabled}
                  onClick={() => addToCalendar(event)}
                >
                  <CalendarCheck className="size-3.5" /> Add to calendar
                </button>
                {manager && (event.kind === "tournament" || event.kind === "social") && (
                  <button
                    type="button"
                    className="app-chip-button min-h-11"
                    disabled={writesDisabled}
                    onClick={() => downloadEventPlanrDraft(event, organisationId, manager)}
                  >
                    Prepare EventPlanr draft
                  </button>
                )}
              </div>
              {mine.length > 0 && (
                <div className="mb-3 space-y-2">
                  {mine.map((playerId) => {
                    const replyRows = data.availability.filter(
                      (row) =>
                        row.organisation_id === organisationId &&
                        row.event_id === event.id &&
                        row.player_id === playerId,
                    );
                    const ambiguous = replyRows.length > 1;
                    return (
                      <div key={playerId} className="office-row flex-wrap">
                        <span className="font-bold">{nameOfPlayer(club, playerId)}</span>
                        <span className="flex flex-wrap gap-1.5">
                          {answers.get(playerId) === "waitlist" && (
                            <Pill tone="warn">On the waiting list</Pill>
                          )}
                          {ambiguous && <Pill tone="warn">Refresh conflicting replies</Pill>}
                          {choices.map((status) => (
                            <button
                              key={status}
                              type="button"
                              className="office-choice"
                              aria-pressed={answers.get(playerId) === status}
                              disabled={closed || writesDisabled || ambiguous}
                              onClick={() => {
                                if (
                                  ambiguous ||
                                  writesDisabled ||
                                  !personalReplyOpen(event, Date.now())
                                )
                                  return;
                                void act(
                                  () =>
                                    office.answerPersonal({
                                      userId: data.userId,
                                      organisationId,
                                      eventId: event.id,
                                      playerId,
                                      status,
                                      previous: replyRows[0] ?? null,
                                    }),
                                  "Answer saved",
                                );
                              }}
                            >
                              {answerLabels[status]}
                            </button>
                          ))}
                        </span>
                      </div>
                    );
                  })}
                  {closed && <p className="office-meta">Answers are closed for this event.</p>}
                </div>
              )}
              {manager && (
                <>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Pill tone="good">{summary.available} available</Pill>
                    <Pill tone="warn">{summary.maybe} maybe</Pill>
                    <Pill tone="bad">{summary.unavailable} can't</Pill>
                    {summary.waitlist > 0 && <Pill tone="warn">{summary.waitlist} waiting</Pill>}
                    <Pill>{summary.noReply.length} no verified reply</Pill>
                    {!closed && summary.noReply.length > 0 && (
                      <button
                        type="button"
                        className="app-chip-button"
                        disabled={writesDisabled}
                        onClick={() =>
                          void remindNow(organisationId, "availability", event.id).catch(
                            (error: unknown) =>
                              toast.error(
                                error instanceof Error
                                  ? error.message
                                  : "Reminders could not be sent.",
                              ),
                          )
                        }
                      >
                        <BellRing className="size-3.5" /> Remind no-replies
                      </button>
                    )}
                    <button
                      type="button"
                      className="app-chip-button"
                      onClick={() => setOpen(open === event.id ? null : event.id)}
                    >
                      {open === event.id ? "Hide answers" : "See answers"}
                    </button>
                    <button
                      type="button"
                      className="app-chip-button"
                      disabled={writesDisabled}
                      onClick={() =>
                        void act(() => changeClubEventStatus(scope, event, "toggle-replies"))
                      }
                    >
                      {event.availability_open ? "Close answers" : "Reopen answers"}
                    </button>
                    <button
                      type="button"
                      className="app-chip-button"
                      disabled={writesDisabled}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Cancel the club event "${event.title}"? Review any linked fixture and travel arrangements separately.`,
                          )
                        )
                          void act(
                            () => changeClubEventStatus(scope, event, "cancel"),
                            "Club event cancelled",
                          );
                      }}
                    >
                      Cancel event
                    </button>
                    {!event.match_id && (
                      <button
                        type="button"
                        className="app-chip-button"
                        disabled={writesDisabled}
                        onClick={() => setEditing(editing === event.id ? null : event.id)}
                      >
                        {editing === event.id ? "Close editor" : "Edit event"}
                      </button>
                    )}
                  </div>
                  {open === event.id && (
                    <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                      {squad.map((playerId) => {
                        const answer = answers.get(playerId);
                        return (
                          <div key={playerId} className="office-row">
                            <span>{nameOfPlayer(club, playerId)}</span>
                            {answer ? (
                              <Pill
                                tone={
                                  answer === "available"
                                    ? "good"
                                    : answer === "maybe" || answer === "waitlist"
                                      ? "warn"
                                      : "bad"
                                }
                              >
                                {answerLabels[answer]}
                              </Pill>
                            ) : (
                              <Pill>No verified reply</Pill>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </OfficeCard>
          );
        })}
      {shown.length > limit && (
        <button
          type="button"
          className="action-secondary min-h-11 w-full"
          onClick={() => setLimit((value) => value + 12)}
        >
          Show more events ({shown.length - limit} remaining)
        </button>
      )}
    </div>
  );
}

function NewEvent({
  club,
  organisationId,
  data,
  act,
  writesDisabled,
}: OfficeProps & { writesDisabled: boolean }) {
  const [kind, setKind] = useState<string>("match");
  const [title, setTitle] = useState("");
  const [teamId, setTeamId] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [replyBy, setReplyBy] = useState("");
  const [cap, setCap] = useState("");
  const ownTeams = club.teams.filter((team) => !team.external);
  const validTeam = !teamId || ownTeams.some((team) => team.id === teamId);
  const plan = {
    title: title.trim(),
    starts_at: fromLocal(startsAt) ?? "",
    ends_at: fromLocal(endsAt),
    location: location.trim() || null,
    notes: notes.trim() || null,
    reply_by: fromLocal(replyBy),
  };
  const capacity = cap ? Number(cap) : null;
  const issue =
    (endsAt && !plan.ends_at) || (replyBy && !plan.reply_by)
      ? "Choose valid optional dates."
      : capacity !== null && (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 200)
        ? "Choose a capacity between 1 and 200."
        : eventPlanIssue(plan);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (writesDisabled || !validTeam || issue) return;
    const ok = await act(
      () =>
        createClubEvent(
          { userId: data.userId, organisationId },
          { ...plan, kind, team_id: teamId || null, squad_cap: capacity },
        ),
      "Event added — players and parents can now answer",
    );
    if (ok) {
      setTitle("");
      setNotes("");
    }
  };
  return (
    <OfficeCard
      title="Add an event"
      description="Matches, nets, tournaments, socials and meetings. Players and parents answer from their own login."
    >
      <form
        onSubmit={(event) => void submit(event)}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        <OfficeField label="Type">
          <select
            className="scorer-input"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          >
            {kinds.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </OfficeField>
        <OfficeField label="Title" className="lg:col-span-2">
          <input
            required
            maxLength={140}
            className="scorer-input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="U13 v Riverside"
          />
        </OfficeField>
        <OfficeField label="Team">
          <select
            className="scorer-input"
            value={teamId}
            onChange={(event) => setTeamId(event.target.value)}
          >
            <option value="">Whole club</option>
            {ownTeams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </OfficeField>
        <OfficeField label="Starts">
          <input
            required
            type="datetime-local"
            className="scorer-input"
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
          />
        </OfficeField>
        <OfficeField label="Ends (optional)">
          <input
            type="datetime-local"
            className="scorer-input"
            value={endsAt}
            onChange={(event) => setEndsAt(event.target.value)}
          />
        </OfficeField>
        <OfficeField label="Where">
          <input
            maxLength={200}
            className="scorer-input"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
          />
        </OfficeField>
        <OfficeField label="Reply by (optional)">
          <input
            type="datetime-local"
            className="scorer-input"
            value={replyBy}
            onChange={(event) => setReplyBy(event.target.value)}
          />
        </OfficeField>
        <OfficeField label="Places (optional)">
          <input
            inputMode="numeric"
            className="scorer-input"
            value={cap}
            onChange={(event) => setCap(event.target.value.replace(/\D/g, ""))}
            placeholder="e.g. 14 — then a waiting list"
          />
        </OfficeField>
        <OfficeField label="Notes" className="sm:col-span-2">
          <input
            maxLength={1000}
            className="scorer-input"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Whites, arrive 45 minutes early"
          />
        </OfficeField>
        {!validTeam && (
          <p role="alert" className="text-sm text-amber-200 sm:col-span-2">
            Choose an available club team or explicitly select Whole club.
          </p>
        )}
        {issue && title.trim() && (
          <p role="alert" className="text-sm text-amber-200 sm:col-span-2">
            {issue}
          </p>
        )}
        <div className="flex items-end">
          <button
            disabled={writesDisabled || !validTeam || Boolean(issue)}
            className="action-primary w-full"
          >
            <CalendarPlus className="size-4" /> Add event
          </button>
        </div>
      </form>
    </OfficeCard>
  );
}
