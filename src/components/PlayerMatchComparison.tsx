import { useEffect, useRef, useState } from "react";
import { ChartNoAxesCombined } from "lucide-react";
import { getCloudClient, isCloudConfigured } from "@/lib/cloud";
import { loadMatchInsights } from "@/lib/match-insights-cloud";
import { comparisonOversLabel, uniqueComparisonOptions } from "@/lib/comparison-options";
import {
  comparableCompletedMatch,
  recordedPlayerMatchSample,
  type PlayerMatchSample,
} from "@/lib/match-comparison";
import type { MatchRecord, PlayerRecord } from "@/lib/platform-cloud";

type TeamName = { id: string; name: string };
type ComparisonMatch = { match: MatchRecord; label: string };

function labelFor(match: MatchRecord, index: number, teams: readonly TeamName[]): string {
  const home = teams.find((team) => team.id === match.homeTeamId)?.name;
  const away = teams.find((team) => team.id === match.awayTeamId)?.name;
  const instant = match.scheduledAt ?? match.startedAt;
  const date =
    instant && Number.isFinite(Date.parse(instant))
      ? new Date(instant).toISOString().slice(0, 16).replace("T", " ") + " UTC"
      : "Date unavailable";
  return `${home && away ? `${home} v ${away}` : `Match ${index + 1}`} · ${date} · ${comparisonOversLabel(match.liveState)}`;
}

export function PlayerMatchComparison({
  organisationId,
  matches,
  players,
  teams,
}: {
  organisationId: string;
  matches: readonly MatchRecord[];
  players: readonly PlayerRecord[];
  teams: readonly TeamName[];
}) {
  const [playerId, setPlayerId] = useState("");
  const [firstId, setFirstId] = useState("");
  const [secondId, setSecondId] = useState("");
  const matchOptions = uniqueComparisonOptions(matches);
  const playerOptions = uniqueComparisonOptions(players);
  const teamOptions = uniqueComparisonOptions(teams);
  const ambiguous = !matchOptions || !playerOptions || !teamOptions;
  const eligible = (matchOptions ?? [])
    .map((match, index) => ({ match, label: labelFor(match, index, teamOptions ?? []) }))
    .filter(({ match }) => comparableCompletedMatch(match.status, match.liveState));
  const first = eligible.find(({ match }) => match.id === firstId);
  const second = eligible.find(({ match }) => match.id === secondId);
  const player = playerOptions?.find((item) => item.id === playerId);
  const ready = Boolean(!ambiguous && player && first && second && firstId !== secondId);
  const selectors = [
    ["First match", firstId, setFirstId],
    ["Second match", secondId, setSecondId],
  ] as const;

  return (
    <details className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">
        <span className="inline-flex items-center gap-2">
          <ChartNoAxesCombined className="size-5" aria-hidden="true" />
          Compare a player across two matches
        </span>
      </summary>
      <p className="mt-2 text-sm text-muted-foreground">
        Compare recorded batting and bowling in two completed club matches. No video, AI model or
        external service is requested. Only conventional two-innings, six-ball-over matches with
        stored score evidence are eligible.
      </p>
      {ambiguous ? (
        <p role="alert" className="mt-4 rounded-xl border border-border p-3 text-sm">
          Comparison choices could not be verified. Refresh the club workspace before comparing.
        </p>
      ) : eligible.length < 2 || players.length === 0 ? (
        <p role="status" className="mt-4 rounded-xl border border-border p-3 text-sm">
          Two eligible completed matches and an available club player are needed.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <label className="grid min-w-0 gap-1 text-sm">
              Player
              <select
                className="scorer-input min-h-11 w-full"
                value={playerId}
                onChange={(event) => setPlayerId(event.target.value)}
              >
                <option value="">Choose a player</option>
                {[...(playerOptions ?? [])]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                {playerId && !player && (
                  <option value={playerId}>Player no longer available</option>
                )}
              </select>
            </label>
            {selectors.map(([label, selected, choose]) => (
              <label key={label} className="grid min-w-0 gap-1 text-sm">
                {label}
                <select
                  className="scorer-input min-h-11 w-full"
                  value={selected}
                  onChange={(event) => choose(event.target.value)}
                >
                  <option value="">Choose a match</option>
                  {eligible.map(({ match, label: name }) => (
                    <option
                      key={match.id}
                      value={match.id}
                      disabled={match.id === (label === "First match" ? secondId : firstId)}
                    >
                      {name}
                    </option>
                  ))}
                  {selected && !eligible.some(({ match }) => match.id === selected) && (
                    <option value={selected}>Match no longer eligible</option>
                  )}
                </select>
              </label>
            ))}
          </div>
          {ready && first && second && player ? (
            <ComparisonRead
              key={JSON.stringify([
                organisationId,
                player.id,
                first.match.id,
                first.match.updatedAt,
                second.match.id,
                second.match.updatedAt,
              ])}
              organisationId={organisationId}
              playerId={player.id}
              first={first}
              second={second}
            />
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              Choose one player and two different eligible matches.
            </p>
          )}
        </div>
      )}
    </details>
  );
}

const display = (value: number | null | undefined, decimals = 0) =>
  value == null ? "—" : value.toFixed(decimals);

function ComparisonRead({
  organisationId,
  playerId,
  first,
  second,
}: {
  organisationId: string;
  playerId: string;
  first: ComparisonMatch;
  second: ComparisonMatch;
}) {
  const [result, setResult] = useState<{
    first: PlayerMatchSample;
    second: PlayerMatchSample;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [checkedAt, setCheckedAt] = useState("");
  const generation = useRef(0);
  const mounted = useRef(false);
  const locked = useRef(false);

  useEffect(() => {
    mounted.current = true;
    const subscription = isCloudConfigured()
      ? getCloudClient().auth.onAuthStateChange((event) => {
          if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
            generation.current += 1;
            locked.current = false;
            setBusy(false);
            setResult(null);
            setCheckedAt("");
            setMessage("");
          }
        })
      : null;
    return () => {
      mounted.current = false;
      generation.current += 1;
      locked.current = false;
      subscription?.data.subscription.unsubscribe();
    };
  }, []);

  const compare = async () => {
    if (!mounted.current || locked.current) return;
    locked.current = true;
    const request = ++generation.current;
    const active = () => mounted.current && request === generation.current;
    setBusy(true);
    setResult(null);
    setMessage("");
    setCheckedAt("");
    try {
      const client = getCloudClient();
      const auth = await client.auth.getUser();
      if (!active()) return;
      if (auth.error || !auth.data.user) throw new Error("Account unavailable");
      const userId = auth.data.user.id;
      const read = (match: MatchRecord) =>
        loadMatchInsights(match.id, {
          organisationId,
          sourceRevision: match.updatedAt,
        });
      const [left, right] = await Promise.all([read(first.match), read(second.match)]);
      const after = await client.auth.getUser();
      if (!active()) return;
      if (after.error || after.data.user?.id !== userId) throw new Error("Account changed");
      setResult({
        first: recordedPlayerMatchSample(left, playerId),
        second: recordedPlayerMatchSample(right, playerId),
      });
      setCheckedAt(new Date().toISOString());
    } catch {
      if (active())
        setMessage(
          "Comparison could not be verified. Refresh the club workspace and check match access and score evidence.",
        );
    } finally {
      if (active()) {
        locked.current = false;
        setBusy(false);
      }
    }
  };
  const rows = result
    ? [
        ["Batting runs", display(result.first.batting?.runs), display(result.second.batting?.runs)],
        [
          "Balls faced",
          display(result.first.batting?.balls),
          display(result.second.batting?.balls),
        ],
        [
          "Strike rate",
          display(result.first.batting?.strikeRate, 2),
          display(result.second.batting?.strikeRate, 2),
        ],
        [
          "Fours / sixes",
          result.first.batting
            ? `${result.first.batting.fours} / ${result.first.batting.sixes}`
            : "—",
          result.second.batting
            ? `${result.second.batting.fours} / ${result.second.batting.sixes}`
            : "—",
        ],
        [
          "Bowling wickets",
          display(result.first.bowling?.wickets),
          display(result.second.bowling?.wickets),
        ],
        [
          "Legal balls bowled",
          display(result.first.bowling?.legalBalls),
          display(result.second.bowling?.legalBalls),
        ],
        [
          "Runs conceded",
          display(result.first.bowling?.runs),
          display(result.second.bowling?.runs),
        ],
        [
          "Economy / six balls",
          display(result.first.bowling?.economy, 2),
          display(result.second.bowling?.economy, 2),
        ],
      ]
    : [];

  return (
    <section aria-label="Two-match comparison result" aria-busy={busy} className="space-y-3">
      <button
        type="button"
        className="action-primary min-h-11"
        disabled={busy}
        onClick={() => void compare()}
      >
        {busy ? "Checking recorded matches…" : result ? "Refresh comparison" : "Compare matches"}
      </button>
      {message && (
        <p role="alert" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {result && (
        <>
          <p role="status" className="text-xs text-muted-foreground">
            Score-record consistency checked · {new Date(checkedAt).toLocaleString("en-GB")}
          </p>
          <table className="w-full table-fixed text-left text-sm tabular-nums">
            <caption className="sr-only">Selected player batting and bowling comparison</caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="py-2 text-xs">
                  Metric
                </th>
                <th scope="col" className="break-words px-2 py-2 text-xs">
                  {first.label}
                </th>
                <th scope="col" className="break-words px-2 py-2 text-xs">
                  {second.label}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([metric, left, right]) => (
                <tr key={metric} className="border-b border-border last:border-0">
                  <th scope="row" className="break-words py-3 text-xs font-medium">
                    {metric}
                  </th>
                  <td className="px-2 py-3 font-semibold">{left}</td>
                  <td className="px-2 py-3 font-semibold">{right}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-muted-foreground">
            A dash means no recorded statistic or unavailable rate, not proof the player did not
            participate. Scheduled overs describe match settings, not actual overs played. Figures are not adjusted
            for opposition, conditions or match length. This
            is a private coaching comparison, not a ranking, AI assessment or formal score sign-off.
          </p>
        </>
      )}
    </section>
  );
}
