import { useState } from "react";
import { TravelWorkspace, type TravelOperations } from "@/components/office/TravelWorkspace";
import type { OfficeProps } from "@/components/office/ui";
import { projectDemoOffice } from "@/lib/demo-matchday";
import { demoSeatCounts } from "@/lib/demo-travel";
import { localPaymentDay } from "@/lib/club-office";
import type { PlatformRole } from "@/lib/platform";
import type { DemoWorkspace } from "@/lib/demo-training";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;

export function DemoTravelDesk({
  workspace,
  practiceNow,
  role,
  dispatch,
}: {
  workspace: DemoWorkspace;
  practiceNow: number;
  role: PlatformRole;
  dispatch: Dispatch;
}) {
  const [error, setError] = useState("");
  const { club, data } = projectDemoOffice(workspace, role, practiceNow, true);
  const write = async (action: string, target: string, value: string, other = "") => {
    if (!dispatch(action, target, value, other)) {
      throw new Error(
        "Practice travel rules rejected this change. Check approval, consent and available seats.",
      );
    }
  };
  const operations: TravelOperations = {
    updateEvent: (id, patch) =>
      write(
        "travel:plan",
        id,
        JSON.stringify([
          patch.travel_meet_point ?? null,
          patch.travel_meet_at ?? null,
          patch.travel_notes ?? null,
        ]),
      ),
    offerRide: (input) =>
      write(
        "travel:offer",
        input.event_id,
        JSON.stringify([input.seats, input.direction, input.meet_point, input.departs_at]),
      ),
    cancelRide: ({ ride }) => write("travel:cancel", ride.id, "", localPaymentDay()),
    requestSeat: ({ ride, playerId, guardianConsent }) =>
      write(
        "travel:request",
        ride.id,
        playerId,
        JSON.stringify([guardianConsent, localPaymentDay()]),
      ),
    setSeat: ({ booking, status }) => write("travel:seat", booking.id, status, localPaymentDay()),
    approveDriver: (input) =>
      write(
        "travel:approve",
        input.userId,
        JSON.stringify([input.expiresOn, input.checksNote]),
        localPaymentDay(),
      ),
    revokeDriver: (id) => write("travel:revoke", id, "", localPaymentDay()),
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
        <p className="panel-kicker">Shared production screens</p>
        <h2 className="font-display text-xl font-bold">Practice travel and lifts</h2>
        <p className="office-meta">
          Switch to safeguarding officer to approve the fictional team manager as a driver. As
          parent, request a junior seat with consent; switch to team manager to confirm. Use
          invented meeting points only. No real transport is arranged.
        </p>
      </section>
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
      <TravelWorkspace
        organisationId={workspace.id}
        role={role}
        club={club}
        data={data}
        act={act}
        writesDisabled={false}
        operations={operations}
        seatCounts={demoSeatCounts(workspace.travel)}
        practice
      />
    </div>
  );
}
