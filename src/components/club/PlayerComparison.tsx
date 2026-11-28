import { useState } from "react";
import type { InsightInningsData } from "@/lib/match-insights";
import { battingComparison, bowlingComparison } from "@/lib/player-comparison";

type Entry = { id: string; values: string[] };

const rate = (value: number | null) => (value === null ? "—" : value.toFixed(2));

export function PlayerComparison({
  innings,
  ballsPerOver,
  playerName,
}: {
  innings: InsightInningsData;
  ballsPerOver: number;
  playerName: (id: string) => string;
}) {
  const [mode, setMode] = useState<"batting" | "bowling">("batting");
  const entries: Entry[] =
    mode === "batting"
      ? battingComparison(innings.balls).map((line) => ({
          id: line.playerId,
          values: [
            String(line.runs),
            String(line.balls),
            rate(line.strikeRate),
            String(line.fours),
            String(line.sixes),
          ],
        }))
      : bowlingComparison(innings.balls, ballsPerOver).map((line) => ({
          id: line.playerId,
          values: [
            String(line.wickets),
            String(line.runs),
            line.overs,
            rate(line.economy),
          ],
        }));
  const metrics =
    mode === "batting"
      ? ["Runs", "Balls faced", "Strike rate", "Fours", "Sixes"]
      : ["Wickets", "Runs conceded", "Overs", "Economy"];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Comparison discipline">
        {(["batting", "bowling"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={mode === option}
            onClick={() => setMode(option)}
            className={`action-secondary min-h-11 capitalize ${mode === option ? "text-gold" : ""}`}
          >
            {option}
          </button>
        ))}
      </div>
      <ComparisonTable
        key={`${innings.id}:${mode}`}
        entries={entries}
        metrics={metrics}
        playerName={playerName}
      />
      <p className="insights-muted text-xs">
        Selected innings only. Figures come from recorded deliveries; an unavailable rate is shown
        as a dash. Small samples are not a reliable measure of overall player ability.
      </p>
    </div>
  );
}

function ComparisonTable({
  entries,
  metrics,
  playerName,
}: {
  entries: Entry[];
  metrics: string[];
  playerName: (id: string) => string;
}) {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const left = entries.find((item) => item.id === first) ?? entries[0];
  const right =
    entries.find((item) => item.id === second && item.id !== left?.id) ??
    entries.find((item) => item.id !== left?.id);
  if (!left || !right) {
    return (
      <p className="insights-muted text-sm">
        At least two players with recorded figures are needed for a comparison.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {([["First player", left.id, setFirst], ["Second player", right.id, setSecond]] as const).map(
          ([label, selected, choose]) => (
            <label key={label} className="block min-w-0">
              <span className="office-label">{label}</span>
              <select
                className="scorer-input min-h-11 w-full"
                value={selected}
                onChange={(event) => choose(event.target.value)}
              >
                {entries
                  .filter((entry) => label === "First player" || entry.id !== left.id)
                  .map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {playerName(entry.id)}
                    </option>
                  ))}
              </select>
            </label>
          ),
        )}
      </div>
      <table className="w-full table-fixed text-left text-sm tabular-nums">
        <caption className="sr-only">Selected player comparison</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="py-2 text-xs">
              Metric
            </th>
            <th scope="col" className="break-words px-2 py-2 text-xs text-gold">
              {playerName(left.id)}
            </th>
            <th scope="col" className="break-words px-2 py-2 text-xs text-gold">
              {playerName(right.id)}
            </th>
          </tr>
        </thead>
        <tbody>
          {metrics.map((metric, index) => (
            <tr key={metric} className="border-b border-border last:border-0">
              <th scope="row" className="py-3 text-xs font-medium">
                {metric}
              </th>
              <td className="px-2 py-3 font-semibold">{left.values[index]}</td>
              <td className="px-2 py-3 font-semibold">{right.values[index]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
