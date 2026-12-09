import { useLayoutEffect, useRef, useState } from "react";
import { TrainingWorkspace } from "@/components/training/TrainingWorkspace";
import { projectDemoOffice } from "@/lib/demo-matchday";
import { visibleDemoCoaching } from "@/lib/demo-coaching";
import { demoLinkedPlayers } from "@/lib/demo-family";
import { can, type PlatformRole } from "@/lib/platform";
import { localPaymentDay } from "@/lib/club-office";
import type { DemoState, DemoWorkspace } from "@/lib/demo-training";
import type { TrainingOperations } from "@/lib/training-contract";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;

export function DemoCoachingDesk({
  workspace,
  practiceNow,
  role,
  dispatch,
  readCurrent,
}: {
  workspace: DemoWorkspace;
  practiceNow: number;
  role: PlatformRole;
  dispatch: Dispatch;
  readCurrent: () => DemoState | null;
}) {
  const dispatchRef = useRef(dispatch);
  useLayoutEffect(() => {
    dispatchRef.current = dispatch;
  }, [dispatch]);
  const { club } = projectDemoOffice(workspace, role, practiceNow);
  const linked = demoLinkedPlayers(workspace, role);
  const coachingClub = can(role, "events.manage")
    ? club
    : {
        ...club,
        players: club.players.filter((player) => linked.includes(player.id)),
        teams: club.teams.filter((team) => team.playerIds.some((id) => linked.includes(id))),
      };
  // Stable adapter for the keyed organisation/role. Reads always use the current local
  // journal rather than a captured snapshot after an asynchronous save.
  const [operations] = useState<TrainingOperations>(() => {
    const current = () => {
      const next = readCurrent()?.workspaces.find((item) => item.id === workspace.id);
      if (!next) throw new Error("This practice session has ended.");
      return visibleDemoCoaching(next, role);
    };
    const write = async (action: string, target: string, value = "", other = "") => {
      if (!dispatchRef.current(action, target, value, other))
        throw new Error("The practice training record was rejected. Check scope and details.");
    };
    return {
      loadSchedule: async () => {
        const data = current();
        const since = Date.now() - 120 * 86_400_000;
        const sessions = data.sessions.filter((session) => Date.parse(session.starts_at) >= since);
        const ids = new Set(sessions.map((session) => session.id));
        return { sessions, attendance: data.attendance.filter((row) => ids.has(row.session_id)) };
      },
      loadPlayer: async (id) => {
        const data = current();
        return {
          goals: data.goals.filter((row) => row.player_id === id),
          feedback: data.feedback.filter((row) => row.player_id === id),
          fitness: data.fitness.filter((row) => row.player_id === id),
        };
      },
      addSession: (row) =>
        write(
          "coaching:session",
          "",
          JSON.stringify([
            row.title,
            row.starts_at,
            row.team_id,
            row.location,
            row.focus,
            row.plan.map((drill) => drill.drillId),
          ]),
        ),
      mark: (sessionId, playerId, status) => write("coaching:mark", sessionId, playerId, status),
      cancel: (id) => write("coaching:cancel", id, new Date().toISOString()),
      remove: (id) => write("coaching:remove", id),
      addGoal: (id, title, targetDate) => write("coaching:goal", id, title, targetDate ?? ""),
      progress: (id, goal, progress) => write("coaching:progress", goal.id, String(progress), id),
      addFeedback: (id, kind, body) => write("coaching:feedback", id, body, kind),
      addFitness: (id, test, result) =>
        write("coaching:fitness", id, String(result), JSON.stringify([test, localPaymentDay()])),
    };
  });
  return (
    <div className="space-y-4">
      <section className="space-y-2 rounded-xl border border-primary/30 bg-card p-4">
        <p className="panel-kicker">Shared production screens</p>
        <h2 className="font-display text-xl font-bold">Practice coaching and player development</h2>
        <p className="office-meta">
          Plan drills, mark fictional attendance and track goals, feedback and sample fitness
          results. Members see their linked player's records only. Never enter real health,
          performance or personal information.
        </p>
      </section>
      <TrainingWorkspace
        organisationId={workspace.id}
        role={role}
        club={coachingClub}
        operations={operations}
      />
    </div>
  );
}
