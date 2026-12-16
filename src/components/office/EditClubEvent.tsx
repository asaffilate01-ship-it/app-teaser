import { useState, type FormEvent } from "react";
import type { ClubEvent } from "@/lib/club-office-cloud";
import { reviseClubEvent } from "@/lib/club-event-cloud";
import { eventLocalInput, eventPlanIssue, sameEventInstant } from "@/lib/club-event-plan";
import { OfficeField, type OfficeProps } from "./ui";
import { fromLocal } from "@/lib/office-format";

export function EditClubEvent({
  event,
  organisationId,
  data,
  act,
  writesDisabled,
  onClose,
}: OfficeProps & {
  event: ClubEvent;
  writesDisabled: boolean;
  onClose: () => void;
}) {
  const [previous] = useState(event);
  const [title, setTitle] = useState(previous.title);
  const [startsAt, setStartsAt] = useState(eventLocalInput(previous.starts_at));
  const [endsAt, setEndsAt] = useState(eventLocalInput(previous.ends_at));
  const [replyBy, setReplyBy] = useState(eventLocalInput(previous.reply_by));
  const [location, setLocation] = useState(previous.location ?? "");
  const [notes, setNotes] = useState(previous.notes ?? "");
  const instant = (input: string, stored: string | null) =>
    input === eventLocalInput(stored) ? stored : fromLocal(input);
  const plan = {
    title: title.trim(),
    starts_at: instant(startsAt, previous.starts_at) ?? "",
    ends_at: instant(endsAt, previous.ends_at),
    reply_by: instant(replyBy, previous.reply_by),
    location: location.trim() || null,
    notes: notes.trim() || null,
  };
  const issue =
    (endsAt && !plan.ends_at) || (replyBy && !plan.reply_by)
      ? "Choose valid optional dates."
      : eventPlanIssue(plan);
  const stale =
    event.updated_at !== previous.updated_at ||
    event.organisation_id !== organisationId ||
    Boolean(event.cancelled_at || event.match_id);
  const timingChanged =
    !sameEventInstant(plan.starts_at, previous.starts_at) ||
    !sameEventInstant(plan.ends_at, previous.ends_at) ||
    plan.location !== previous.location;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (writesDisabled || stale || issue) return;
    if (
      timingChanged &&
      !window.confirm(
        "Change these match arrangements? Review existing availability, team selections and lifts afterward; they will not be automatically changed.",
      )
    )
      return;
    const saved = await act(
      () => reviseClubEvent({ userId: data.userId, organisationId }, previous, plan),
      "Event arrangements updated",
    );
    if (saved) onClose();
  };

  return (
    <form
      className="mb-4 grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2"
      onSubmit={(e) => void submit(e)}
    >
      <div className="sm:col-span-2">
        <p className="font-bold">Edit event arrangements</p>
        <p className="office-meta">
          Existing team selections, availability and transport bookings are retained.
        </p>
      </div>
      <OfficeField label="Event title" className="sm:col-span-2">
        <input
          className="scorer-input"
          required
          maxLength={140}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </OfficeField>
      <OfficeField label="Starts">
        <input
          className="scorer-input"
          type="datetime-local"
          required
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
        />
      </OfficeField>
      <OfficeField label="Ends (optional)">
        <input
          className="scorer-input"
          type="datetime-local"
          value={endsAt}
          onChange={(e) => setEndsAt(e.target.value)}
        />
      </OfficeField>
      <OfficeField label="Reply by (optional)">
        <input
          className="scorer-input"
          type="datetime-local"
          value={replyBy}
          onChange={(e) => setReplyBy(e.target.value)}
        />
      </OfficeField>
      <OfficeField label="Venue">
        <input
          className="scorer-input"
          maxLength={200}
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        />
      </OfficeField>
      <OfficeField label="Match-day instructions" className="sm:col-span-2">
        <textarea
          className="scorer-input min-h-24"
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Arrival, lunch, tea and equipment arrangements"
        />
      </OfficeField>
      {(stale || issue) && (
        <p role="alert" className="text-sm text-amber-200 sm:col-span-2">
          {stale ? "This event changed. Close and reopen the editor before saving." : issue}
        </p>
      )}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button
          className="action-primary"
          type="submit"
          disabled={writesDisabled || stale || Boolean(issue)}
        >
          Save arrangements
        </button>
        <button className="action-secondary" type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
