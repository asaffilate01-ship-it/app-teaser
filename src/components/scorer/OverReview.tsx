import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { deliveryLabel, type CricketMatch } from "@/lib/cricket";
import {
  compareOverTally,
  latestCompletedOverReview,
  type CompletedOverReview,
} from "@/lib/over-review";

export function OverReview({ match }: { match: CricketMatch }) {
  const review = latestCompletedOverReview(match);
  if (!review) return null;
  return <ReviewCard key={review.key} review={review} />;
}

function ReviewCard({ review }: { review: CompletedOverReview }) {
  const [runs, setRuns] = useState("");
  const [wickets, setWickets] = useState("");
  const comparison = compareOverTally(review.boundaryScore, runs, wickets);

  return (
    <section className="broadcast-panel space-y-3" aria-label="Completed over review">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="panel-kicker inline-flex items-center gap-2">
          <ClipboardCheck className="size-4" aria-hidden="true" />
          Over {review.over} review
        </h3>
        <p className="text-sm font-semibold tabular-nums">
          {review.boundaryScore.runs}/{review.boundaryScore.wickets} · {review.boundaryScore.overs}
        </p>
      </div>
      <p className="text-xs text-muted-foreground">
        {review.atBoundary
          ? "Over completed. Compare with the other scorer."
          : "Last completed over; current play may have moved on."}{" "}
        Check the recorded figures without stopping scoring.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Net runs", review.netRuns],
          ["Extras", review.extras],
          ["Delivery wickets", review.deliveryWickets],
          ["Legal / total balls", review.legalBalls + " / " + review.deliveryCount],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-base font-bold tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      {review.wicketPenalty > 0 && (
        <p className="text-xs text-muted-foreground">
          Net runs include {review.wicketPenalty} runs deducted under pairs rules.
        </p>
      )}
      <details className="rounded-xl border border-border p-3">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">
          Compare with an independent scorebook
        </summary>
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Completed over deliveries">
          {review.balls.map((ball) => (
            <span
              key={ball.id}
              className="rounded-lg border border-border px-2 py-1 text-xs tabular-nums"
            >
              {ball.over}.{ball.ball} · {deliveryLabel(ball)}
            </span>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <label className="grid min-w-0 gap-1 text-xs">
            Scorebook runs
            <input
              className="scorer-input min-h-11 w-full"
              inputMode="decimal"
              value={runs}
              maxLength={10}
              onChange={(event) => setRuns(event.target.value)}
            />
          </label>
          <label className="grid min-w-0 gap-1 text-xs">
            Scorebook wickets
            <input
              className="scorer-input min-h-11 w-full"
              inputMode="numeric"
              value={wickets}
              maxLength={5}
              onChange={(event) => setWickets(event.target.value)}
            />
          </label>
        </div>
        <p role="status" className="mt-3 text-sm font-semibold">
          {comparison === "matches"
            ? "Recorded totals match your entries."
            : comparison === "different"
              ? "Totals differ. Review the scorecard and corrections before confirming with the other scorer."
              : comparison === "invalid"
                ? "Enter whole-number totals."
                : "Enter the cumulative totals at the end of this over."}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Local comparison only; not a saved confirmation or formal sign-off. Wicket totals at the
          boundary include recorded retirements. Nothing is sent or changed.
        </p>
      </details>
    </section>
  );
}
