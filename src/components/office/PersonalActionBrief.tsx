import { useState } from "react";
import { ArrowRight, CalendarCheck, Car, ClipboardList, Shirt } from "lucide-react";
import type { MatchdayAction } from "@/lib/matchday-actions";
import { OfficeCard, Pill, type OfficeProps } from "./ui";
import { nameOfPlayer } from "@/lib/office-format";

const actionUi = {
  reply: { icon: CalendarCheck, label: "Open availability" },
  "selection-review": { icon: ClipboardList, label: "Open team sheets" },
  "lift-request": { icon: Car, label: "Open travel" },
  "overdue-kit": { icon: Shirt, label: "Open equipment" },
};

export function PersonalActionBrief({
  actions,
  club,
  recordsBusy,
  onNavigate,
}: {
  actions: readonly MatchdayAction[];
  club: OfficeProps["club"];
  recordsBusy: boolean;
  onNavigate: (destination: MatchdayAction["destination"], eventId?: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const urgent = actions.filter((item) => item.urgent).length;
  const visible = expanded ? actions : actions.slice(0, 6);
  return (
    <OfficeCard
      title="Your match-day action list"
      description="Suggested next steps from your loaded fixtures, replies, travel and equipment records. No AI model or external service is called."
      action={<Pill tone={urgent > 0 ? "warn" : "good"}>{actions.length} to review</Pill>}
    >
      {recordsBusy && (
        <p className="office-meta mb-3" role="status">
          The club office is refreshing or not ready to save. Check current records before acting.
        </p>
      )}
      {actions.length === 0 ? (
        <p className="office-meta">
          No outstanding actions identified from loaded fixtures in the next 14 days or overdue
          equipment. Check club announcements separately.
        </p>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <div className="office-stat">
              <span className="office-label">Due soon or overdue</span>
              <strong className="tabular-nums">{urgent}</strong>
            </div>
            <div className="office-stat">
              <span className="office-label">Other actions</span>
              <strong className="tabular-nums">{actions.length - urgent}</strong>
            </div>
          </div>
          <div className="grid gap-2 xl:grid-cols-2">
            {visible.map((item) => {
              const { icon: Icon, label } = actionUi[item.kind];
              return (
                <div key={item.id} className="rounded-xl border border-border p-3">
                  <div className="flex items-start gap-3">
                    <Icon className="mt-1 size-5 shrink-0" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="break-words font-bold">{item.title}</h3>
                        {item.urgent && (
                          <Pill tone="warn">
                            {item.kind === "overdue-kit" ? "Overdue" : "Due soon"}
                          </Pill>
                        )}
                      </div>
                      <p className="office-meta">{nameOfPlayer(club, item.playerId)}</p>
                      <p className="mt-2 text-sm">{item.detail}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="action-secondary mt-3 min-h-11 w-full justify-between"
                    onClick={() => onNavigate(item.destination, item.eventId)}
                  >
                    {label} <ArrowRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
          {actions.length > 6 && (
            <button
              type="button"
              className="action-secondary mt-3 min-h-11 w-full justify-center"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Show fewer actions" : `Show all ${actions.length} actions`}
            </button>
          )}
        </>
      )}
    </OfficeCard>
  );
}
