import { matchResult } from "@/lib/cricket";
import { can, type PlatformRole } from "@/lib/platform";
import { demoLeagueTable, type DemoWorkspace } from "@/lib/demo-training";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;

export function DemoResultsDesk({
  workspace,
  role,
  dispatch,
}: {
  workspace: DemoWorkspace;
  role: PlatformRole;
  dispatch: Dispatch;
}) {
  const table = demoLeagueTable(workspace);
  const completed = workspace.fixtures.flatMap((fixture) => {
    const match = workspace.matches[fixture.id];
    const result = match?.status === "completed" ? matchResult(match) : null;
    return result ? [{ fixture, result }] : [];
  });
  const name = (id: string) => workspace.teams.find((team) => team.id === id)?.name ?? "Team";
  const manager = can(role, "fixtures.manage");

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div>
        <p className="panel-kicker">Practice competition</p>
        <h2 className="font-display text-xl font-bold">Results and league table</h2>
        <p className="office-meta">
          Complete a scoring exercise, then switch to an authorised organiser to review its result.
          Only reviewed results count. Practice rules: win 2 points, tie or no result 1 point; loss
          0. Rankings use points and wins, not net run rate.
        </p>
      </div>
      <div className="grid gap-2 xl:grid-cols-2">
        {completed.map(({ fixture, result }) => {
          const reviewed = workspace.reviewedResults.includes(fixture.id);
          return (
            <div key={fixture.id} className="space-y-2 rounded-lg border border-border p-3">
              <h3 className="break-words text-sm font-semibold">
                {name(fixture.home)} v {name(fixture.away)}
              </h3>
              <p className="text-sm">{result.text}</p>
              <p className="office-meta">
                {reviewed ? "Reviewed; counted in table" : "Awaiting organiser review"}
              </p>
              {manager && (
                <button
                  type="button"
                  className="action-secondary min-h-11"
                  onClick={() => dispatch(reviewed ? "result:reopen" : "result:review", fixture.id)}
                >
                  {reviewed ? "Reopen result for correction" : "Approve practice result"}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {!completed.length && (
        <p className="office-meta">No completed matches yet. Finish both innings in Matches.</p>
      )}
      <p className="office-meta" role="status">
        {table.counted} reviewed results counted
      </p>
      <div className="grid gap-2">
        {table.rows.map((row, index) => (
          <div
            key={row.teamId}
            className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border p-3"
          >
            <span className="font-display text-lg font-bold tabular-nums">{index + 1}</span>
            <div className="min-w-0">
              <p className="break-words font-semibold">{name(row.teamId)}</p>
              <p className="office-meta">
 ·  ·  ·  ·  ·  {row.played} played · {row.won} won · {row.tied} tied · {row.lost} lost  {" "}
 ·  ·  ·  ·  ·  {row.noResult} NR
 ·  ·  ·  ·   </p>
            </div>
            <span className="text-right font-bold tabular-nums">{row.points} pts</span>
          </div>
        ))}
      </div>
    </section>
  );
}
