import { ClipboardCheck } from "lucide-react";
import type { Assessment, TrainingDestination } from "@/lib/demo-assessments";

export function DemoTrainingEvidence({
  tasks,
  onNavigate,
}: {
  tasks: readonly Assessment[];
  onNavigate?: (destination: TrainingDestination) => void;
}) {
  const complete = tasks.filter((task) => task.complete).length;
  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div>
        <p className="panel-kicker">Practical assessments</p>
        <h2 className="flex items-center gap-2 font-display text-xl font-bold">
          <ClipboardCheck className="size-5" aria-hidden="true" /> Training progress
        </h2>
        <p className="office-meta">
          Completion is calculated from the current practice records and role actions. No button can
          mark a task complete. Switch roles for handovers; reset removes the evidence.
        </p>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-semibold" role="status">
          {complete} of {tasks.length} practical tasks complete
        </p>
        <progress
          className="h-2 w-full accent-primary"
          value={complete}
          max={Math.max(1, tasks.length)}
          aria-label="Practical training progress"
        />
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        {tasks.map((task) => (
          <article key={task.id} className="space-y-2 rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">{task.title}</h3>
              <span className="office-pill">
                {task.complete ? "Evidence recorded" : "Not yet complete"}
              </span>
            </div>
            <p className="office-meta">{task.instruction}</p>
            {onNavigate && (
              <button
                type="button"
                className="action-secondary min-h-11"
                onClick={() => onNavigate(task.destination)}
              >
                Open practice workspace
              </button>
            )}
          </article>
        ))}
      </div>
      <p className="office-meta">
        Local scenario evidence only. This is not an accredited qualification or a production audit.
      </p>
    </section>
  );
}
