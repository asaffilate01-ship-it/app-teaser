import { useRef, useState } from "react";
import { can } from "@/lib/platform";
import {
  eventSquad,
  selectionWarnings,
  type Availability,
  type SelectionLike,
} from "@/lib/club-office";
import type { office } from "@/lib/club-office-cloud";
import type { changeTeamSheetPublication } from "@/lib/club-event-cloud";
import { verifiedClubAvailability } from "@/lib/availability-planner";
import { clubMatchReadiness } from "@/lib/club-match-readiness";
import { buildSquadCover } from "@/lib/squad-cover";
import { SquadCoverDesk } from "./SquadCoverDesk";
import { freeBattingPositions, orderTeamSheet, teamSheetPublicationIssues } from "@/lib/team-sheet";
import {
  Empty,
  OfficeCard,
  OfficeField,
  Pill,
  nameOfPlayer,
  upcoming,
  when,
  type OfficeProps,
} from "./ui";

const slots = [
  ["playing", "Playing"],
  ["twelfth", "12th"],
  ["reserve", "Reserve"],
] as const;

export type SelectionPanelProps = OfficeProps & {
  writesDisabled: boolean;
  initialEventId?: string | undefined;
  initialSideSize?: number;
  onEventChange?: (id: string) => void;
};

export type SelectionOperations = Pick<
  typeof office,
  "changeTeamPick" | "setTeamBattingOrder" | "setRole"
> & { publish: typeof changeTeamSheetPublication };

/** Shared real screen; callers must supply the mutation boundary. */
export function SelectionWorkspace(
  props: SelectionPanelProps & { operations: SelectionOperations },
) {
  const { data, club, role, organisationId, act, writesDisabled, operations } = props;
  const manager = can(role, "events.manage");
  const events = upcoming(data.events).filter(
    (event) =>
      event.organisation_id === organisationId &&
      (event.kind === "match" || event.kind === "tournament"),
  );
  const [eventId, setEventId] = useState(props.initialEventId ?? events[0]?.id ?? "");
  const [playerSearch, setPlayerSearch] = useState("");
  const [focusedPlayerId, setFocusedPlayerId] = useState<string | null>(null);
  const rosterRef = useRef<HTMLDivElement>(null);
  const [responseFilter, setResponseFilter] = useState("all");
  const [sideSize, setSideSize] = useState(props.initialSideSize ?? 11);
  const [publishing, setPublishing] = useState(false);
  const [memberEventId, setMemberEventId] = useState(props.initialEventId ?? "");
  const publishLock = useRef(false);
  const event = eventId ? events.find((item) => item.id === eventId) : events[0];

  if (!manager) {
    const published = events.filter((item) => item.selection_published_at);
    const visible = memberEventId
      ? published.filter((item) => item.id === memberEventId)
      : published;
    return (
      <div className="space-y-4">
        <OfficeCard
          title="Published team sheets"
          description="Review your club's published lineups. Availability and selection are separate; a place in the lineup is not an attendance confirmation."
        >
          <OfficeField label="Fixture">
            <select
              className="scorer-input"
              value={memberEventId}
              onChange={(item) => {
                setMemberEventId(item.target.value);
                props.onEventChange?.(item.target.value);
              }}
            >
              <option value="">All published fixtures</option>
              {published.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} · {when(item.starts_at)}
                </option>
              ))}
              {memberEventId && !published.some((item) => item.id === memberEventId) && (
                <option value={memberEventId}>Selected fixture is no longer published</option>
              )}
            </select>
          </OfficeField>
          {writesDisabled && (
            <p role="status" className="office-meta mt-3">
              Records are refreshing or may be stale. Verify current details before travelling.
            </p>
          )}
        </OfficeCard>
        {visible.length === 0 && <Empty>No published team sheet is available for this view.</Empty>}
        {visible.map((item) => {
          const picks = data.selections.filter(
            (row) => row.organisation_id === organisationId && row.event_id === item.id,
          );
          return (
            <OfficeCard
              key={item.id}
              title={item.title}
              description={[when(item.starts_at), item.location].filter(Boolean).join(" · ")}
              action={<Pill>Published</Pill>}
            >
              <p className="office-meta mb-3">Published {when(item.selection_published_at)}</p>
              <TeamSheet picks={picks} club={club} myPlayerIds={data.myPlayerIds} />
            </OfficeCard>
          );
        })}
      </div>
    );
  }
  if (!event) {
    return (
      <div className="space-y-3">
        <Empty>Choose an available match or tournament to manage its team sheet.</Empty>
        {events.length > 0 && (
          <OfficeField label="Event">
            <select
              className="scorer-input"
              value=""
              onChange={(item) => {
                setEventId(item.target.value);
                props.onEventChange?.(item.target.value);
              }}
            >
              <option value="">Select event</option>
              {events.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} · {when(item.starts_at)}
                </option>
              ))}
            </select>
          </OfficeField>
        )}
      </div>
    );
  }

  const picks = data.selections.filter(
    (row) => row.organisation_id === organisationId && row.event_id === event.id,
  );
  const answers =
    verifiedClubAvailability(organisationId, data.availability).get(event.id) ??
    new Map<string, Availability>();
  const warnings = selectionWarnings(
    picks.map((pick): SelectionLike => ({
      playerId: pick.player_id,
      slot: pick.slot as SelectionLike["slot"],
      captain: pick.captain,
      wicketkeeper: pick.wicketkeeper,
    })),
    answers,
    sideSize,
  );
  const squad = eventSquad(
    event.team_id,
    club.teams,
    club.players.map((player) => player.id),
  ).sort((a, b) => {
    const rank = (id: string) => {
      const status = answers.get(id);
      return status ? { available: 0, maybe: 1, waitlist: 1, unavailable: 3 }[status] : 2;
    };
    return rank(a) - rank(b);
  });
  const query = playerSearch.trim().toLowerCase();
  const visibleSquad = squad.filter((id) => {
    const status = answers.get(id);
    const matchesResponse =
      responseFilter === "all" ||
      (responseFilter === "unanswered" ? !status : status === responseFilter);
    return (
      (!focusedPlayerId || id === focusedPlayerId) &&
      matchesResponse &&
      nameOfPlayer(club, id).toLowerCase().includes(query)
    );
  });
  const readiness = clubMatchReadiness(event, squad, data, new Date().toISOString().slice(0, 10));
  const readinessCards = [
    ["Available", readiness.availability.available],
    ["Maybe", readiness.availability.maybe],
    ["Unavailable", readiness.availability.unavailable],
    ["Waiting list", readiness.availability.waitlist],
    ["No reply shown", readiness.availability.noReply.length],
    ["Playing", readiness.playing],
    ["Outbound lift confirmed", readiness.outbound],
    ["Return lift confirmed", readiness.inbound],
  ] as const;
  const cover = buildSquadCover({
    event,
    events: data.events,
    picks: data.selections,
    replies: data.availability,
    squad,
    sideSize,
  });
  const outsideSquad = picks.filter((pick) => !squad.includes(pick.player_id));
  const publicationIssues = teamSheetPublicationIssues(picks, squad, sideSize);
  const canPublish = publicationIssues.length === 0;
  const editsDisabled = writesDisabled || publishing || Boolean(event.selection_published_at);
  const keyFor = (playerId: string) => ({
    organisation_id: organisationId,
    event_id: event.id,
    player_id: playerId,
  });
  const publish = async () => {
    if (publishLock.current || writesDisabled) return;
    if (!event.selection_published_at) {
      if (!canPublish || outsideSquad.length) return;
      if (
        warnings.length &&
        !window.confirm(
          `Publish this team sheet with the following warnings?\n\n${warnings.join("\n")}`,
        )
      )
        return;
    }
    publishLock.current = true;
    setPublishing(true);
    try {
      await act(
        () =>
          operations.publish({ userId: data.userId, organisationId }, event, {
            picks,
            availability: data.availability,
            eligiblePlayerIds: squad,
            sideSize,
          }),
        event.selection_published_at ? "Team sheet hidden" : "Team sheet published to members",
      );
    } finally {
      publishLock.current = false;
      setPublishing(false);
    }
  };
  return (
    <div className="space-y-4">
      <OfficeCard
        title="Pick the side"
        description="Only staff see this until you publish it. Players who said they can't make it are listed last."
        action={
          <button
            type="button"
            className={event.selection_published_at ? "action-secondary" : "action-primary"}
            disabled={
              writesDisabled ||
              publishing ||
              (!event.selection_published_at && (!canPublish || outsideSquad.length > 0))
            }
            onClick={() => void publish()}
          >
            {publishing
              ? "Saving…"
              : event.selection_published_at
                ? "Unpublish"
                : "Publish team sheet"}
          </button>
        }
      >
        <div className="mb-3 grid gap-3 sm:grid-cols-[1fr_8rem]">
          <OfficeField label="Event">
            <select
              className="scorer-input"
              value={event.id}
              disabled={publishing}
              onChange={(item) => {
                setEventId(item.target.value);
                props.onEventChange?.(item.target.value);
                setFocusedPlayerId(null);
                setPlayerSearch("");
                setResponseFilter("all");
              }}
            >
              {events.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} · {when(item.starts_at)}
                </option>
              ))}
            </select>
          </OfficeField>
          <OfficeField label="Side size">
            <input
              type="number"
              min={4}
              max={15}
              className="scorer-input"
              value={sideSize}
              disabled={editsDisabled}
              onChange={(item) =>
                setSideSize(Math.max(4, Math.min(15, Math.round(Number(item.target.value) || 11))))
              }
            />
          </OfficeField>
        </div>
        {!squad.length && (
          <Empty>No eligible players in this squad. Check the assigned team roster.</Empty>
        )}
        <section className="mb-4 space-y-3 rounded-xl border border-border p-3">
          <div>
            <h3 className="font-semibold">Match-day readiness</h3>
            <p className="office-meta">
              Loaded club records only. Players may arrange transport independently.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {readinessCards.map(([label, value]) => (
              <div key={label} className="office-stat">
                <span className="office-label">{label}</span>
                <strong className="tabular-nums">{value}</strong>
              </div>
            ))}
          </div>
          <div className="space-y-1 text-sm">
            <p>{event.selection_published_at ? "Team sheet published" : "Draft team sheet"}</p>
            <p>Meeting point: {event.travel_meet_point || "Not recorded"}</p>
            <p>Meeting time: {when(event.travel_meet_at) || "Not recorded"}</p>
            <p>{readiness.overdueLoans} overdue kit loans shown for selected players</p>
          </div>
          {readiness.selectedWithoutYes.length > 0 && (
            <div role="status" className="space-y-1">
              <Pill tone="warn">Selected without an available reply</Pill>
              <p className="office-meta">
                {readiness.selectedWithoutYes.map((id) => nameOfPlayer(club, id)).join(", ")}
              </p>
            </div>
          )}
          {readiness.timingUnverified.length > 0 && (
            <div role="status" className="space-y-1">
              <Pill tone="warn">Other fixture timing unverified</Pill>
              <p className="office-meta">
                {readiness.timingUnverified.map((id) => nameOfPlayer(club, id)).join(", ")}
              </p>
            </div>
          )}
          {(
            [
              ["Published overlapping selections", readiness.publishedClashes],
              ["Draft overlapping selections", readiness.draftClashes],
              ["Overlaps with unverified publication", readiness.unverifiedPublicationClashes],
            ] as const
          ).map(([label, ids]) =>
            ids.length > 0 ? (
              <div key={label} role="status" className="space-y-1">
                <Pill tone="warn">{label}</Pill>
                <p className="office-meta">
                  {ids.map((id) => nameOfPlayer(club, id)).join(", ")}
                </p>
              </div>
            ) : null,
          )}
        </section>
        {event.selection_published_at ? (
          <section className="mb-4 rounded-xl border border-border p-3">
            <h3 className="font-semibold">Published lineup</h3>
            <p className="office-meta mb-3">
              Published {when(event.selection_published_at)}. Unpublish before changing the lineup.
            </p>
            <TeamSheet picks={picks} club={club} myPlayerIds={data.myPlayerIds} />
          </section>
        ) : (
          <p className="office-meta mb-3">
            Review the playing side and warnings before publishing. The lineup and selected players'
            availability are checked again before the publication request.
          </p>
        )}
        {publicationIssues.length > 0 && !event.selection_published_at && (
          <div role="alert" className="mb-3 space-y-1">
            {publicationIssues.map((issue) => (
              <p key={issue} className="text-sm text-amber-200">
                {issue}
              </p>
            ))}
            <p className="office-meta">Correct these issues before publishing.</p>
          </div>
        )}
        {outsideSquad.length > 0 && (
          <div role="alert" className="mb-3 space-y-2 rounded-xl border border-amber-300/30 p-3">
            <p className="text-sm text-amber-200">
              Remove players who are no longer eligible before publishing this team sheet.
            </p>
            {outsideSquad.map((pick) => (
              <div key={pick.id} className="office-row">
                <span>{nameOfPlayer(club, pick.player_id)}</span>
                <button
                  type="button"
                  className="app-chip-button"
                  disabled={editsDisabled}
                  onClick={() =>
                    void act(() =>
                      operations.changeTeamPick({
                        userId: data.userId,
                        key: keyFor(pick.player_id),
                        previous: pick,
                        slot: null,
                      }),
                    )
                  }
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
        {warnings.length > 0 && (
          <ul className="mb-3 space-y-1">
            {warnings.map((warning) => (
              <li key={warning}>
                <Pill tone="warn">{warning}</Pill>
              </li>
            ))}
          </ul>
        )}
        <SquadCoverDesk
          key={event.id}
          club={club}
          review={cover}
          recordsBusy={writesDisabled}
          onReview={(playerId) => {
            setFocusedPlayerId(playerId);
            setPlayerSearch("");
            setResponseFilter("all");
            rosterRef.current?.scrollIntoView({ block: "start" });
          }}
        />
        <div ref={rosterRef} className="mb-3 scroll-mt-24 space-y-2">
          {focusedPlayerId && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Pill>Reviewing {nameOfPlayer(club, focusedPlayerId)}</Pill>
              <button
                type="button"
                className="app-chip-button min-h-11"
                onClick={() => setFocusedPlayerId(null)}
              >
                Clear player focus
              </button>
            </div>
          )}
        </div>
        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          <OfficeField label="Find player">
            <input
              type="search"
              className="scorer-input"
              value={playerSearch}
              onChange={(item) => {
                setFocusedPlayerId(null);
                setPlayerSearch(item.target.value);
              }}
              placeholder="Player name"
            />
          </OfficeField>
          <OfficeField label="Availability filter">
            <select
              className="scorer-input"
              value={responseFilter}
              onChange={(item) => {
                setFocusedPlayerId(null);
                setResponseFilter(item.target.value);
              }}
            >
              <option value="all">All responses</option>
              <option value="available">Available</option>
              <option value="maybe">Maybe</option>
              <option value="unavailable">Unavailable</option>
              <option value="waitlist">Waiting list</option>
              <option value="unanswered">No reply</option>
            </select>
          </OfficeField>
        </div>
        <p className="office-meta mb-3" role="status">
          Showing {visibleSquad.length} of {squad.length} eligible players
        </p>
        {visibleSquad.length === 0 && <Empty>No players match these filters.</Empty>}
        <div className="grid gap-2 xl:grid-cols-2">
          {visibleSquad.map((playerId) => {
            const playerPicks = picks.filter((row) => row.player_id === playerId);
            const ambiguous = playerPicks.length > 1;
            const pick = ambiguous ? undefined : playerPicks[0];
            const answer = answers.get(playerId);
            const positions = freeBattingPositions(picks, playerId, sideSize);
            const setOrder = (position: number | null) => {
              if (editsDisabled || ambiguous || !pick) return;
              if (position !== null && !positions.includes(position)) return;
              void act(() =>
                operations.setTeamBattingOrder({
                  userId: data.userId,
                  key: keyFor(playerId),
                  previous: pick,
                  position,
                  sideSize,
                }),
              );
            };
            return (
              <div key={playerId} className="office-row flex-wrap">
                <span className="min-w-0">
                  <span className="font-bold">{nameOfPlayer(club, playerId)}</span>{" "}
                  {ambiguous && <Pill tone="warn">Duplicate picks — refresh before editing</Pill>}
                  {answer && (
                    <Pill
                      tone={answer === "available" ? "good" : answer === "maybe" ? "warn" : "bad"}
                    >
                      {answer === "unavailable" ? "can't" : answer}
                    </Pill>
                  )}
                </span>
                <span className="flex flex-wrap gap-1">
                  {slots.map(([slot, label]) => (
                    <button
                      key={slot}
                      type="button"
                      className="office-choice"
                      disabled={editsDisabled || ambiguous}
                      aria-pressed={pick?.slot === slot}
                      onClick={() =>
                        void act(() =>
                          operations.changeTeamPick({
                            userId: data.userId,
                            key: keyFor(playerId),
                            previous: pick ?? null,
                            slot: pick?.slot === slot ? null : slot,
                          }),
                        )
                      }
                    >
                      {label}
                    </button>
                  ))}
                  {pick?.slot === "playing" && (
                    <>
                      <button
                        type="button"
                        className="office-choice"
                        disabled={editsDisabled || ambiguous}
                        aria-pressed={pick.captain}
                        onClick={() =>
                          void act(() => operations.setRole(event.id, playerId, "captain"))
                        }
                      >
                        C
                      </button>
                      <button
                        type="button"
                        className="office-choice"
                        disabled={editsDisabled || ambiguous}
                        aria-pressed={pick.wicketkeeper}
                        onClick={() =>
                          void act(() => operations.setRole(event.id, playerId, "wicketkeeper"))
                        }
                      >
                        WK
                      </button>
                    </>
                  )}
                </span>
                {pick?.slot === "playing" && (
                  <label className="flex w-full items-center justify-between gap-2 text-sm">
                    <span className="office-meta">Batting position</span>
                    <select
                      className="scorer-input min-h-11 w-36"
                      value={pick.batting_order ?? ""}
                      disabled={editsDisabled || ambiguous}
                      aria-label={`${nameOfPlayer(club, playerId)} batting position`}
                      onChange={(item) =>
                        setOrder(item.target.value === "" ? null : Number(item.target.value))
                      }
                    >
                      <option value="">Unassigned</option>
                      {pick.batting_order !== null && !positions.includes(pick.batting_order) && (
                        <option value={pick.batting_order} disabled>
                          {pick.batting_order} (review)
                        </option>
                      )}
                      {positions.map((position) => (
                        <option key={position} value={position}>
                          {position}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {pick && pick.slot !== "playing" && pick.batting_order !== null && (
                  <button
                    type="button"
                    className="app-chip-button"
                    disabled={editsDisabled || ambiguous}
                    onClick={() => setOrder(null)}
                  >
                    Clear invalid batting position
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </OfficeCard>
    </div>
  );
}

function TeamSheet({
  picks,
  club,
  myPlayerIds,
}: {
  picks: OfficeProps["data"]["selections"];
  club: OfficeProps["club"];
  myPlayerIds: string[];
}) {
  return (
    <div className="grid gap-3">
      {picks.length === 0 && <Empty>No verified lineup rows were loaded.</Empty>}
      {slots.map(([slot, label]) => {
        const rows = orderTeamSheet(picks.filter((pick) => pick.slot === slot));
        if (!rows.length) return null;
        return (
          <div key={slot}>
            <p className="office-label mb-2">
              {label} · {rows.length}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {rows.map((pick) => (
                <div
                  key={pick.id}
                  className="flex min-h-12 min-w-0 items-center gap-2 rounded-lg border border-border bg-muted/20 p-2"
                >
                  {slot === "playing" && (
                    <span className="w-7 shrink-0 text-center text-sm font-bold tabular-nums">
                      {pick.batting_order ?? "—"}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold">
                      {nameOfPlayer(club, pick.player_id)}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {pick.captain && <Pill>Captain</Pill>}
                      {pick.wicketkeeper && <Pill>Wicketkeeper</Pill>}
                      {myPlayerIds.includes(pick.player_id) && (
                        <Pill tone="good">Linked player</Pill>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
