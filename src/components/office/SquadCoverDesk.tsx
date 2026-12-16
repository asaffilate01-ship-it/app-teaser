import { useState } from "react";
import { ArrowDown, ClipboardList } from "lucide-react";
import {
  buildSquadCover,
  selectionCommitmentLabel,
  type CoverState,
  type SelectionCommitment,
} from "@/lib/squad-cover";
import { Empty, Pill, type OfficeProps } from "./ui";
import { nameOfPlayer, when } from "@/lib/office-format";

const groups = [
  ["available", "Available"],
  ["review", "Needs review"],
  ["unavailable", "Unavailable / published clash"],
] as const;

const roles = {
  unselected: "Not selected",
  twelfth: "12th player",
  reserve: "Reserve",
  ambiguous: "Conflicting selection rows",
} as const;

export function SquadCoverDesk({
  club,
  review,
  recordsBusy,
  onReview,
}: {
  club: OfficeProps["club"];
  review: ReturnType<typeof buildSquadCover>;
  recordsBusy: boolean;
  onReview: (playerId: string) => void;
}) {
  const [filter, setFilter] = useState<CoverState>("available");
  const [expanded, setExpanded] = useState(false);
  const rows = review.candidates.filter((item) => item.state === filter);
  const visible = expanded ? rows : rows.slice(0, 6);

  return (
    <section className="mb-4 space-y-3 rounded-xl border border-border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold">
          <ClipboardList className="size-4" aria-hidden="true" /> Squad cover desk
        </h3>
        <Pill tone={review.openPlaces ? "warn" : undefined}>
          {review.openPlaces} unfilled playing places
        </Pill>
      </div>
      <p className="office-meta">
        Advisory candidates from the loaded eligible squad and verified replies. Availability is not
        acceptance. Draft overlaps need review; published overlaps remain flagged separately. No
        player is automatically selected.
      </p>
      {recordsBusy && (
        <p className="office-meta" role="status">
          Records may be stale. Refresh before relying on this shortlist.
        </p>
      )}
      {review.playingForReview.length > 0 && (
        <div className="rounded-lg border border-border p-2">
          <p className="text-sm font-semibold">
            {review.playingForReview.length} playing selections need review
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {review.playingForReview.map((id) => (
              <button
                key={id}
                type="button"
                className="app-chip-button min-h-11 max-w-full whitespace-normal"
                onClick={() => onReview(id)}
              >
                {nameOfPlayer(club, id)}
              </button>
            ))}
          </div>
          {review.playingCommitments.map(({ playerId, details }) => (
            <div key={playerId} className="mt-3 border-t border-border pt-2">
              <p className="text-sm font-semibold">{nameOfPlayer(club, playerId)}</p>
              <CommitmentDetails details={details} />
            </div>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {groups.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            className={`office-stat min-h-14 text-left ${filter === value ? "ring-2 ring-primary" : ""}`}
            onClick={() => {
              setFilter(value);
              setExpanded(false);
            }}
          >
            <span className="office-label">{label}</span>
            <strong className="tabular-nums">
              {review.candidates.filter((item) => item.state === value).length}
            </strong>
          </button>
        ))}
      </div>
      {rows.length === 0 && <Empty>No eligible candidates in this category.</Empty>}
      <div className="grid gap-2 xl:grid-cols-2">
        {visible.map((item) => (
          <div
            key={item.playerId}
            className="min-w-0 space-y-2 rounded-lg border border-border p-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 break-words font-semibold">
                {nameOfPlayer(club, item.playerId)}
              </span>
              <Pill>{roles[item.role]}</Pill>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Pill tone={item.reply === "available" ? "good" : undefined}>
                {item.reply ?? "No verified reply"}
              </Pill>
              {item.duplicateReply && <Pill tone="warn">Duplicate reply records</Pill>}
              {item.commitments.clashes.length > 0 && <Pill tone="warn">Fixture overlap</Pill>}
              {item.commitments.uncertain.length > 0 && <Pill tone="warn">Timing unverified</Pill>}
              {item.state === "available" && <Pill>No recorded clash</Pill>}
            </div>
            <CommitmentDetails details={item.commitments.details} />
            <button
              type="button"
              className="action-secondary min-h-11 w-full justify-between"
              onClick={() => onReview(item.playerId)}
            >
              Review player <ArrowDown className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
      {rows.length > 6 && (
        <button
          type="button"
          className="action-secondary min-h-11 w-full justify-center"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Show fewer" : `Show all ${rows.length} candidates`}
        </button>
      )}
      <p className="office-meta">
        Check external commitments, travel and playing roles with the player. Missing fixture end
        times are not assumed to be conflict-free.
      </p>
    </section>
  );
}

function CommitmentDetails({ details }: { details: readonly SelectionCommitment[] }) {
  if (!details.length) return null;
  return (
    <div className="space-y-2" aria-label="Other recorded selections">
      {details.slice(0, 3).map((item) => (
        <div key={item.eventId} className="rounded-lg border border-border p-2 text-sm">
          <p className="break-words font-semibold">{item.title}</p>
          {item.startsAt && <p className="office-meta">{when(item.startsAt)}</p>}
          <p className="office-meta">{selectionCommitmentLabel(item)}</p>
        </div>
      ))}
      {details.length > 3 && (
        <p className="office-meta">{details.length - 3} more commitments in loaded records.</p>
      )}
    </div>
  );
}
