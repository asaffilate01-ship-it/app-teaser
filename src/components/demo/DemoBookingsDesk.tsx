import { useCallback, useState } from "react";
import { BookingsWorkspace, type BookingOperations } from "@/components/office/BookingsWorkspace";
import type { OfficeProps } from "@/components/office/ui";
import { demoBusySlots, projectDemoBookings } from "@/lib/demo-bookings";
import { projectDemoOffice } from "@/lib/demo-matchday";
import type { PlatformRole } from "@/lib/platform";
import type { DemoWorkspace } from "@/lib/demo-training";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;

export function DemoBookingsDesk({
  workspaces,
  workspace,
  practiceNow,
  role,
  dispatch,
}: {
  workspaces: readonly DemoWorkspace[];
  workspace: DemoWorkspace;
  practiceNow: number;
  role: PlatformRole;
  dispatch: Dispatch;
}) {
  const [error, setError] = useState("");
  const { club, data } = projectDemoOffice(workspace, role, practiceNow);
  const projection = projectDemoBookings(workspaces, workspace, role);
  const busySlots: BookingOperations["busySlots"] = useCallback(
    async (id, from, to) => {
      const slots = demoBusySlots(workspaces, workspace.id, role, id, from, to);
      if (slots === null)
        throw new Error("This practice ground is no longer available to request.");
      return slots;
    },
    [workspaces, workspace.id, role],
  );
  const write = async (action: string, target: string, value = "", other = "") => {
    if (!dispatch(action, target, value, other)) {
      throw new Error(
        "Practice booking was rejected. Check the booking state, permissions and clashes.",
      );
    }
  };
  const operations: BookingOperations = {
    busySlots,
    bookOwnGround: (input) =>
      write(
        "booking:request",
        input.ground_id,
        JSON.stringify([
          input.title,
          input.purpose ?? "other",
          input.starts_at,
          input.ends_at,
          input.note ?? null,
        ]),
        "own",
      ),
    requestOtherGround: (input) =>
      write(
        "booking:request",
        input.groundId,
        JSON.stringify([
          input.title,
          input.purpose,
          input.startsAt,
          input.endsAt,
          input.note || null,
        ]),
        "external",
      ),
    decideBooking: (id, status) => write("booking:decision", id, status),
    cancelBooking: (id) => write("booking:cancel", id),
    setGroundBookable: (id, bookable, note) =>
      write("booking:directory", id, JSON.stringify([bookable, note])),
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
  return (
    <div className="space-y-4">
      <section className="space-y-2 rounded-xl border border-primary/30 bg-card p-4">
        <p className="panel-kicker">Shared production screen</p>
        <h2 className="font-display text-xl font-bold">Practice ground booking</h2>
        <p className="office-meta">
          Request another fictional club's open ground, then switch organisation and act as club
          admin to approve or decline it. Return to the requester to see the decision. Add grounds
          in Matches and open them here. No real venue is booked.
        </p>
      </section>
      {error && (
        <p className="text-sm" role="alert">
          {error}
        </p>
      )}
      <BookingsWorkspace
        organisationId={workspace.id}
        role={role}
        club={club}
        data={{
          ...data,
          grounds: projection.grounds,
          bookableGrounds: projection.bookableGrounds,
          bookings: projection.bookings,
        }}
        act={act}
        operations={operations}
        groundLabels={projection.groundLabels}
        practice
      />
    </div>
  );
}
