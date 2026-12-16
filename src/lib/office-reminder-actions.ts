import { toast } from "sonner";
import { channelLabels, type ReminderChannel } from "@/lib/reminders";
import { sendRemindersNow } from "@/lib/reminders.functions";

export type Kind = "availability" | "fees" | "umpires";

/** Says how many reminders went out, and on which channels. */
function sentSummary(queued: number, sent: Partial<Record<ReminderChannel, number>>): string {
  if (!queued)
    return "Nobody to remind right now — anyone already reminded in the last hour is skipped.";
  const extra = (Object.entries(sent) as [ReminderChannel, number][])
    .filter(([, count]) => count > 0)
    .map(
      ([channel, count]) =>
        `${count} ${channelLabels[channel].toLowerCase()}${count === 1 ? "" : "s"}`,
    );
  return `${queued} reminder${queued === 1 ? "" : "s"} sent in the app${extra.length ? `, plus ${extra.join(", ")}` : ""}.`;
}

export async function remindNow(
  organisationId: string,
  kind: Kind,
  target?: string,
): Promise<void> {
  const result = await sendRemindersNow({
    data: { organisationId, kind, ...(target ? { target } : {}) },
  });
  if (!result.ok) throw new Error(result.error ?? "Reminders could not be sent.");
  toast.success(sentSummary(result.queued, result.sent));
  window.dispatchEvent(new Event("criclume:reminders"));
}
