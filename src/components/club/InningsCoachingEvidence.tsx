import { inningsCoachingEvidence } from "@/lib/innings-coaching-evidence";
import type { InsightBall } from "@/lib/match-insights";

function percent(value: number | null) {
  return value === null ? "—" : `${value.toFixed(1)}%`;
}

export function InningsCoachingEvidence({ balls }: { balls: InsightBall[] }) {
  const evidence = inningsCoachingEvidence(balls);
  if (!evidence.deliveries) return null;
  const metrics = [
    {
      label: "Dot-ball rate",
      value: percent(evidence.dotBallPercent),
      detail: `${evidence.dotBalls} of ${evidence.legalBalls} legal balls without runs`,
    },
    {
      label: "Extras share",
      value: percent(evidence.extraPercent),
      detail: `${evidence.extras} extra runs; ${evidence.wideNoBallRuns} from wides/no-balls`,
    },
    {
      label: "Four/six run share",
      value: percent(evidence.fourSixPercent),
      detail: `${evidence.fourSixRuns} runs on deliveries recorded as four or six bat runs`,
    },
    {
      label: "Shot-map coverage",
      value: percent(evidence.placementPercent),
      detail: `${evidence.placedRuns} mapped bat runs; ${evidence.unplacedRuns} unmapped`,
    },
  ];
  return (
    <section className="broadcast-panel space-y-3" aria-label="Coaching evidence">
      <div>
        <h3 className="panel-kicker">Coaching evidence</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Scoring patterns from {evidence.deliveries} recorded deliveries in this innings.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="rounded-xl border border-border p-3">
            <p className="text-xs font-semibold text-muted-foreground">{metric.label}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-gold">{metric.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{metric.detail}</p>
          </div>
        ))}
      </div>
      {evidence.unplacedRuns > 0 && (
        <p className="rounded-lg border border-amber-300/30 p-3 text-xs text-muted-foreground">
          Some bat runs have no mapped shot location. Review the coverage before interpreting the
          wagon wheel as a complete picture of the innings.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        These descriptive figures use recorded scoring data, not AI predictions or measured player
        ability. Run shares use gross scoring before wicket deductions. A dash indicates that the
        denominator is zero.
      </p>
    </section>
  );
}
