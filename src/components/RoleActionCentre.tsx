import { ArrowRight } from "lucide-react";
import { roleLabels, type PlatformRole } from "@/lib/platform";
import type { WorkspaceSection } from "@/lib/workspace-priority";
import { workspaceTasks } from "@/lib/workspace-tasks";
import { workspaceTaskEvidence } from "@/lib/workspace-evidence";
import type { PlatformDashboardData } from "@/lib/platform-cloud";

export function RoleActionCentre({
  role,
  kind,
  available,
  data,
  onOpen,
}: {
  role: PlatformRole;
  kind: "club" | "league" | "academy" | "school";
  available: readonly WorkspaceSection[];
  data?: PlatformDashboardData;
  onOpen: (section: WorkspaceSection) => void;
}) {
  const actions = workspaceTasks(role, kind, available);
  if (actions.length === 0) return null;
  return (
    <section
      aria-labelledby="role-actions-title"
      className="rounded-2xl border border-border bg-card p-4 sm:p-5"
    >
      <p className="panel-kicker">{roleLabels[role]} workspace</p>
      <h2 id="role-actions-title" className="mt-1 text-xl font-bold">
        Where would you like to start?
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Shortcuts to your day-to-day work. Counts reflect the last loaded records; access and plan checks still
        apply.
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {actions.map((action) => (
          <button
            key={action.section}
            type="button"
            onClick={() => onOpen(action.section)}
            className="group flex min-h-20 min-w-0 items-center justify-between gap-3 rounded-xl border border-border bg-background p-3 text-left transition-colors hover:border-primary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="min-w-0">
              <span className="block font-semibold text-foreground">{action.title}</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                {action.detail}
              </span>
              {data && workspaceTaskEvidence(role, action.section, data) && (
                <span className="mt-2 block text-xs font-semibold text-foreground">
                  {workspaceTaskEvidence(role, action.section, data)}
                </span>
              )}
            </span>
            <ArrowRight
              className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground"
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
    </section>
  );
}
