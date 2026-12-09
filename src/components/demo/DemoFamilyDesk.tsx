import { useState } from "react";
import { AccessWorkspace, type AccessOperations } from "@/components/office/AccessWorkspace";
import type { OfficeProps } from "@/components/office/ui";
import { projectDemoOffice } from "@/lib/demo-matchday";
import { demoLinkedPlayers } from "@/lib/demo-family";
import { can, type PlatformRole } from "@/lib/platform";
import type { DemoWorkspace } from "@/lib/demo-training";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;

export function DemoFamilyDesk({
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
  const { club, data } = projectDemoOffice(workspace, role, practiceNow);
  const linked = demoLinkedPlayers(workspace, role);
  const write = async (action: string, target: string, value = "", other = "") => {
    if (!dispatch(action, target, value, other)) {
      throw new Error(
        "Practice family link rejected. Check the player, active persona and current links.",
      );
    }
  };
  const operations: AccessOperations = {
    create: (_scope, input) =>
      write("family:link", input.playerId, input.memberId, input.relationship),
    remove: (_scope, row) => write("family:unlink", row.id),
  };
  const act: OfficeProps["act"] = async (action) => {
    try {
      await action();
      setError("");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Family link was not saved.");
      return false;
    }
  };
  return (
    <div className="space-y-4">
      <section className="space-y-2 rounded-xl border border-primary/30 bg-card p-4">
        <p className="panel-kicker">Shared production screen</p>
        <h2 className="font-display text-xl font-bold">Practice family access</h2>
        <p className="office-meta">
          Family links control the member's practice availability, team sheets, travel, fees, kit
          and coaching records. Removing a link revokes access and cancels active consented ride
          bookings made by that guardian. Previous club records are retained.
        </p>
        {!can(role, "guardians.manage") && (
          <div className="space-y-2">
            <p className="font-semibold">{linked.length} linked practice players</p>
            {club.players
              .filter((player) => linked.includes(player.id))
              .map((player) => (
                <p key={player.id} className="rounded-lg border border-border p-2 text-sm">
                  {player.name}
                  {player.isJunior ? " (junior)" : ""}
                </p>
              ))}
          </div>
        )}
      </section>
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
      <AccessWorkspace
        organisationId={workspace.id}
        role={role}
        data={data}
        club={club}
        act={act}
        operations={operations}
        writesDisabled={false}
        practice
      />
    </div>
  );
}
