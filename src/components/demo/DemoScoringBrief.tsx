import { nextBallIsFreeHit, type CricketMatch } from "@/lib/cricket";
import {
  canRecordPracticeBall,
  practiceBallGroups,
  practiceScoringContext,
} from "@/lib/demo-scoring";

export function DemoScoringBrief({ match }: { match: CricketMatch }) {
  const brief = practiceScoringContext(match);
  const live = match.status === "live";
  return (
    <section className="space-y-3 rounded-lg border border-border bg-background p-3">
      <h3 className="font-semibold">Rules-based match briefing</h3>
      {live && nextBallIsFreeHit(match) && (
        <p role="status" className="rounded-lg border border-primary p-3 text-sm font-semibold">
          Free hit: only permitted dismissals can be recorded.
        </p>
      )}
      {live && (
        <dl className="grid grid-cols-2 gap-3">
          <div>
            <dt className="office-meta">Legal balls remaining</dt>
            <dd className="font-display text-xl font-bold tabular-nums">
              {brief.ballsRemaining ?? "Unlimited"}
            </dd>
          </div>
          <div>
            <dt className="office-meta">Wickets remaining</dt>
            <dd className="font-display text-xl font-bold tabular-nums">
              {brief.wicketsRemaining}
            </dd>
          </div>
          {brief.target !== null && (
            <>
              <div>
                <dt className="office-meta">Runs needed (target {brief.target})</dt>
                <dd className="font-display text-xl font-bold tabular-nums">{brief.runsNeeded}</dd>
              </div>
              <div>
                <dt className="office-meta">Required runs per over</dt>
                <dd className="font-display text-xl font-bold tabular-nums">
                  {brief.requiredRate?.toFixed(2) ?? "—"}
                </dd>
              </div>
            </>
          )}
        </dl>
      )}
      {!live && (
        <p className="text-sm" role="status">
          {brief.result ?? "Innings completed. Start the next innings to continue."}
        </p>
      )}
      <p className="office-meta">Calculated from the current practice scorecard, not an AI call.</p>
    </section>
  );
}

export function DemoScoringControls({
  match,
  onBall,
  onUndo,
  onContinue,
}: {
  match: CricketMatch;
  onBall: (value: string) => void;
  onUndo: () => void;
  onContinue: () => void;
}) {
  const brief = practiceScoringContext(match);
  return (
    <div className="space-y-3">
      {match.status === "live" &&
        practiceBallGroups.map((group) => (
          <fieldset key={group.title} className="min-w-0 space-y-2">
            <legend className="text-sm font-semibold">{group.title}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {group.balls.map((ball) => (
                <button
                  key={ball.value}
                  type="button"
                  className="action-secondary min-h-11 whitespace-normal"
                  disabled={!canRecordPracticeBall(match, ball.value)}
                  onClick={() => onBall(ball.value)}
                >
                  {ball.label}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="action-secondary min-h-11"
          disabled={!match.innings.at(-1)?.deliveries.length}
          onClick={onUndo}
        >
          Undo delivery
        </button>
        {brief.nextAction && (
          <button type="button" className="action-primary min-h-11" onClick={onContinue}>
            {brief.nextAction}
          </button>
        )}
      </div>
    </div>
  );
}
