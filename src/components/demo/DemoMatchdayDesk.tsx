import { useRef, useState } from "react";
import { AvailabilityPlanner } from "@/components/office/AvailabilityPlanner";
import { MyMatchdayWorkspace } from "@/components/office/MyMatchdayWorkspace";
import {
  SelectionWorkspace,
  type SelectionOperations,
} from "@/components/office/SelectionWorkspace";
import type { OfficeProps } from "@/components/office/ui";
import { demoSelectionResponse, projectDemoOffice } from "@/lib/demo-matchday";
import { demoFeePlayer } from "@/lib/demo-finance";
import { can, type PlatformRole } from "@/lib/platform";
import type { DemoWorkspace } from "@/lib/demo-training";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;
type View = "planning" | "selection" | "personal";
const button = "action-secondary min-h-11";

export function DemoMatchdayDesk({
  workspace,
  role,
  dispatch,
  onFees,
  onStore,
  onTravel,
}: {
  workspace: DemoWorkspace;
  role: PlatformRole;
  dispatch: Dispatch;
  onFees: () => void;
  onStore: () => void;
  onTravel: () => void;
}) {
  const manager = can(role, "events.manage");
  const [now] = useState(Date.now);
  const [view, setView] = useState<View>(manager ? "planning" : "personal");
  const [eventId, setEventId] = useState<string | undefined>();
  const [error, setError] = useState("");
  const scheduleRef = useRef<HTMLDivElement>(null);
  const { data, club } = projectDemoOffice(workspace, role, now);
  const linked = demoFeePlayer(role);
  const write = async (action: string, target: string, value: string, other: string) => {
    if (!dispatch(action, target, value, other)) {
      throw new Error("Practice records rejected this change. Review the current selection.");
    }
  };
  const operations: SelectionOperations = {
    changeTeamPick: ({ key, slot }) =>
      write("matchday:slot", key.event_id, key.player_id, slot ?? "remove"),
    setTeamBattingOrder: ({ key, position, sideSize }) =>
      write("matchday:order", key.event_id, key.player_id, (position ?? "none") + ":" + sideSize),
    setRole: (id, playerId, field) => write("matchday:role", id, playerId, field),
    publish: (_scope, event, review) =>
      write(
        event.selection_published_at ? "matchday:unpublish" : "matchday:publish",
        event.id,
        String(review.sideSize),
        new Date().toISOString(),
      ),
  };
  const act: OfficeProps["act"] = async (action) => {
    try {
      await action();
      setError("");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Practice change was not recorded.");
      return false;
    }
  };
  const props: OfficeProps = { organisationId: workspace.id, role, data, club, act };
  const openSelection = (id: string) => {
    setEventId(id);
    setView("selection");
  };
  const published = data.events.filter((event) => event.selection_published_at);
  const responseRows = data.selections.filter(
    (pick) =>
      published.some((event) => event.id === pick.event_id) &&
      (manager || pick.player_id === linked) &&
      (!eventId || pick.event_id === eventId),
  );

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-xl border border-primary/30 bg-card p-4">
        <p className="panel-kicker">Shared production screens</p>
        <h2 className="font-display text-xl font-bold">Practice match-day office</h2>
        <p className="office-meta">
          These are the actual availability, team selection and My Cricket components. Their writes
          are connected only to fictional session records. Travel and kit records are also connected
          to their shared workspaces.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className={button}
            aria-pressed={view !== "selection"}
            onClick={() => {
              setEventId(undefined);
              setView(manager ? "planning" : "personal");
            }}
          >
            {manager ? "Availability planner" : "My Cricket"}
          </button>
          <button
            type="button"
            className={button}
            aria-pressed={view === "selection"}
            onClick={() => setView("selection")}
          >
            Team sheets
          </button>
        </div>
      </section>
      {error && <p role="alert">{error}</p>}
      {view === "planning" && manager && (
        <AvailabilityPlanner {...props} recordsBusy={false} onSelectEvent={openSelection} />
      )}
      {view === "personal" && linked && (
        <div ref={scheduleRef} className="scroll-mt-20">
          <MyMatchdayWorkspace
            {...props}
            writesDisabled={false}
            allowedDestinations={["events", "selection", "fees", "store", "travel"]}
            answerPersonal={({ eventId: id, playerId, status }) =>
              write("matchday:reply", id, playerId, status)
            }
            onNavigate={(destination, id) => {
              if (destination === "fees") onFees();
              else if (destination === "store") onStore();
              else if (destination === "travel") onTravel();
              else if (destination === "selection") {
                setEventId(id);
                setView("selection");
              } else if (destination === "events") {
                scheduleRef.current?.scrollIntoView({ block: "start" });
              }
            }}
          />
        </div>
      )}
      {view === "selection" && (
        <>
          <SelectionWorkspace
            {...props}
            key={eventId ?? "all"}
            initialEventId={eventId}
            initialSideSize={6}
            onEventChange={setEventId}
            writesDisabled={false}
            operations={operations}
          />
          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <h3 className="font-semibold">Practice selection responses</h3>
            <p className="office-meta">
              Fixture-specific acceptance is a local training extension. Unpublishing a lineup
              clears its responses so members can review the revised selection.
            </p>
            {responseRows.length === 0 && (
              <p className="office-meta">No published selections in this view.</p>
            )}
            {responseRows.map((pick) => {
              const response = demoSelectionResponse(
                workspace.matchday,
                pick.event_id,
                pick.player_id,
              );
              const player = club.players.find((item) => item.id === pick.player_id);
              const event = data.events.find((item) => item.id === pick.event_id);
              return (
                <div key={pick.id} className="space-y-2 rounded-lg border border-border p-3">
                  <p className="text-sm font-semibold">{player?.name ?? "Practice player"}</p>
                  <p className="office-meta">{event?.title}</p>
                  <p className="text-sm">
                    {pick.slot} / {response}
                  </p>
                  {!manager && (
                    <div className="flex flex-wrap gap-2">
                      {(["accepted", "declined", "withdrawn"] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          className={button}
                          disabled={
                            status === response ||
                            (status === "withdrawn" && response !== "accepted")
                          }
                          onClick={() =>
                            dispatch("matchday:response", pick.event_id, pick.player_id, status)
                          }
                        >
                          {status === "accepted"
                            ? "Accept"
                            : status === "declined"
                              ? "Decline"
                              : "Withdraw"}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
