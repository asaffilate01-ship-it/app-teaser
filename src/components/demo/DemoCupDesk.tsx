import { useState } from "react";
import { can, type PlatformRole } from "@/lib/platform";
import { practiceCupFinalists, practiceCupWinner } from "@/lib/demo-cup";
import { demoFixtureCapacity } from "@/lib/demo-fixtures";
import type { DemoWorkspace } from "@/lib/demo-training";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;

export function DemoCupDesk({
  workspace,
  role,
  dispatch,
  onOpenFixture,
}: {
  workspace: DemoWorkspace;
  role: PlatformRole;
  dispatch: Dispatch;
  onOpenFixture: (id: string) => void;
}) {
  const [seeds, setSeeds] = useState(["", "", "", ""]);
  const teams = workspace.teams.filter((team) => team.players.length >= 2);
  const chosen = seeds.filter(Boolean);
  const capacity = demoFixtureCapacity(workspace);
  const valid =
    seeds.slice(0, 3).every(Boolean) &&
    new Set(chosen).size === chosen.length &&
    chosen.every((id) => teams.some((team) => team.id === id)) &&
    capacity >= chosen.length - 1;
  const manage = can(role, "competition.manage");
  const cup = workspace.cup;
  const name = (id: string) => workspace.teams.find((team) => team.id === id)?.name ?? "Team";
  const finalists = practiceCupFinalists(workspace);
  const champion = cup?.finalId ? practiceCupWinner(workspace, cup.finalId) : null;

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div>
        <p className="panel-kicker">Separate competition</p>
        <h2 className="font-display text-xl font-bold">Practice knockout cup</h2>
        <p className="office-meta">
          Three or four seeded teams. Play the two-over fixtures using the scorer, review each
          winner and create the final. Ties use the scoring engine's Super Over. Cup results never
          contribute to league points or NRR.
        </p>
      </div>
      {!cup ? (
        manage ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (valid) dispatch("cup:create", "", JSON.stringify(chosen));
            }}
          >
            <div className="grid gap-2 sm:grid-cols-2">
              {seeds.map((id, index) => (
                <label key={index} className="block min-w-0">
                  <span className="office-label">
                    Seed {index + 1}
                    {index === 3 ? " (optional)" : ""}
                  </span>
                  <select
                    className="scorer-input"
                    required={index !== 3}
                    value={id}
                    onChange={(event) =>
                      setSeeds((previous) =>
                        previous.map((value, i) => (i === index ? event.target.value : value)),
                      )
                    }
                  >
                    <option value="">{index === 3 ? "Bye" : "Select team"}</option>
                    {teams.map((team) => (
                      <option
                        key={team.id}
                        value={team.id}
                        disabled={seeds.some((value, i) => i !== index && value === team.id)}
                      >
                        {team.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <p className="office-meta">
              Select three distinct teams for a top-seed bye, or four for two semifinals. Creation
              reserves capacity for the final.
            </p>
            <button type="submit" className="action-primary min-h-11" disabled={!valid}>
              Create practice cup
            </button>
          </form>
        ) : (
          <p className="office-meta">A competition administrator must seed the cup first.</p>
        )
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="space-y-2">
              <h3 className="font-semibold">Semifinals</h3>
              {cup.semifinals.map((tie, index) => {
                const winner = tie.fixtureId
                  ? practiceCupWinner(workspace, tie.fixtureId)
                  : tie.home;
                return (
                  <article key={tie.home} className="space-y-2 rounded-lg border border-border p-3">
                    <p className="office-label">Semifinal {index + 1}</p>
                    <p className="break-words font-semibold">{name(tie.home)}</p>
                    <p className="break-words text-sm">{tie.away ? name(tie.away) : "Bye"}</p>
                    <p className="office-meta">
                      {winner ? "Advances: " + name(winner) : "Awaiting reviewed winner"}
                    </p>
                    {tie.fixtureId && (
                      <button
                        type="button"
                        className="action-secondary min-h-11"
                        onClick={() => onOpenFixture(tie.fixtureId!)}
                      >
                        Open semifinal
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold">Final</h3>
              <article className="space-y-2 rounded-lg border border-border p-3">
                {finalists ? (
                  <p className="break-words font-semibold">{finalists.map(name).join(" v ")}</p>
                ) : (
                  <p className="office-meta">Waiting for both sides to advance.</p>
                )}
                {cup.finalId ? (
                  <button
                    type="button"
                    className="action-secondary min-h-11"
                    onClick={() => onOpenFixture(cup.finalId!)}
                  >
                    Open final
                  </button>
                ) : manage ? (
                  <button
                    type="button"
                    className="action-primary min-h-11"
                    disabled={!finalists}
                    onClick={() => dispatch("cup:final", cup.id)}
                  >
                    Create final from winners
                  </button>
                ) : null}
                {champion && (
                  <p role="status" className="break-words font-semibold">
                    Reviewed cup winner: {name(champion)}
                  </p>
                )}
              </article>
            </div>
          </div>
          {cup.finalId && (
            <p className="office-meta">
              Semifinal results are locked after creating the final. Final corrections use the
              existing reopening and review process.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
