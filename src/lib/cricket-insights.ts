import type { MatchRecord } from "@/lib/platform-cloud";
import type { IntelligenceTask } from "@/lib/omniqora";

type MatchSnapshot = Pick<MatchRecord, "liveState" | "status" | "updatedAt">;
export type CricketPreview = {
  mode: "deterministic";
  headline: string;
  facts: string[];
  coachingPrompts: string[];
  limitations: string[];
  sourceUpdatedAt: string;
};

function integer(value: unknown, max: number, min = 0): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max
    ? value
    : null;
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Only classify allowlisted public delivery chips, never user notes or player identities. */
function recentBallEvidence(value: unknown) {
  const rows = Array.isArray(value) ? value.slice(-6) : [];
  let recognised = 0;
  let extras = 0;
  let fourSixMarkers = 0;
  for (const entry of rows) {
    const label = object(entry)["label"];
    if (typeof label !== "string" || label.length > 40) continue;
    if (label === "W" || label === "·" || label === "0") {
      recognised += 1;
      continue;
    }
    const parts = label.split("+");
    if (
      !parts.length ||
      parts.some(
        (part) => !/^(?:[1-9][0-9]?|(?:[1-9][0-9]?)?(?:Wd|Nb)|[1-9][0-9]?(?:B|Lb|P))$/.test(part),
      )
    )
      continue;
    recognised += 1;
    if (parts.some((part) => /(?:Wd|Nb)$/.test(part))) extras += 1;
    if (parts.some((part) => part === "4" || part === "6")) fourSixMarkers += 1;
  }
  return { total: rows.length, recognised, extras, fourSixMarkers };
}

/**
 * Useful even before GenAI is activated. These are deterministic scoreboard
 * observations and prompts, NOT AI predictions, technique assessments or
 * recommendations derived from player profiles or video.
 */
export function buildCricketPreview(match: MatchSnapshot, task: IntelligenceTask): CricketPreview {
  const data = match.liveState ?? {};
  const runs = integer(data["runs"], 2000, -2000);
  const wickets = integer(data["wickets"], 10);
  const settings = object(data["settings"]);
  const ballsPerOver = integer(settings["ballsPerOver"], 10, 1);
  const target = integer(data["target"], 3000);
  const overs =
    typeof data["overs"] === "string" && /^\d{1,3}\.\d$/.test(data["overs"])
      ? data["overs"]
      : null;
  const oversParts = overs?.split(".").map(Number);
  const oversValid = Boolean(
    oversParts && ballsPerOver !== null && oversParts[1]! < ballsPerOver,
  );
  const balls = recentBallEvidence(data["recent"]);
  const facts: string[] = [];
  const coachingPrompts: string[] = [];
  const limitations = [
    "Based on available aggregate scoring only; no player identities or video were analysed.",
    "These are rules-based prompts, not GenAI output or validated coaching decisions.",
  ];

  if (runs !== null && wickets !== null) {
    facts.push(
      `Score: ${runs}/${wickets}${overs && oversValid ? ` after ${overs} ${ballsPerOver === 5 ? "five-ball sets" : "overs"}` : ""}.`,
    );
  } else {
    facts.push("A complete score is not available yet; add confirmed deliveries first.");
  }

  if (runs !== null && target !== null && target > 0 && match.status === "live") {
    const needed = Math.max(0, target - runs);
    facts.push(
      needed > 0
        ? `The batting side needs ${needed} more run${needed === 1 ? "" : "s"} to reach the target.`
        : "The recorded target has been reached.",
    );
  }

  if (oversValid && oversParts && ballsPerOver !== null && runs !== null) {
    const [completedOvers, ballsInOver] = oversParts;
    const legalBalls = (completedOvers ?? 0) * ballsPerOver + (ballsInOver ?? 0);
    if (legalBalls > 0) {
      const rr = (runs * ballsPerOver) / legalBalls;
      facts.push(`Run rate: ${rr.toFixed(2)} per ${ballsPerOver} legal balls.`);
    }
  } else if (overs) {
    limitations.push("Run rate is unavailable without consistent recorded overs and balls per over.");
  }
  if (runs !== null && runs < 0)
    limitations.push(
      "The recorded team score is negative. Confirm deductions and format rules before interpreting it.",
    );

  if (balls.recognised > 0) {
    facts.push(
      `Recognised ${balls.recognised} of ${balls.total} recent scored events: ${balls.fourSixMarkers} four/six-run markers and ${balls.extras} recorded wide/no-ball markers.`,
    );
    limitations.push(
      "Delivery chips are score labels, not independently verified boundary or technique evidence.",
    );
    if (balls.extras > 0)
      coachingPrompts.push(
        `Review bowling control: ${balls.extras} wide/no-ball marker${balls.extras === 1 ? "" : "s"} among the recognised entries.`,
      );
    if (balls.fourSixMarkers > 0)
      coachingPrompts.push(
        "Review the recent four/six-run markers with the scorer and coach before drawing conclusions about shot placement.",
      );
  } else {
    limitations.push("Recent delivery details are unavailable for this match.");
  }
  if (balls.recognised < balls.total && balls.recognised > 0)
    limitations.push("Some recent delivery labels could not be classified and were excluded.");

  if (wickets !== null && wickets >= 6 && runs !== null && runs >= 0) {
    coachingPrompts.push(
      `With ${wickets} wickets recorded, discuss batting risk in the context of this match's rules.`,
    );
  }

  switch (task) {
    case "batting_coach":
      coachingPrompts.push(
        "Discuss strike rotation and running between wickets; individual shot technique is not available from the aggregate score.",
      );
      break;
    case "bowling_coach":
      coachingPrompts.push(
        "Plan a line-and-length practice drill; use delivery-level evidence before evaluating individual bowlers.",
      );
      break;
    case "fielding_review":
      coachingPrompts.push(
        "Collect fielding positions and consented footage for coach review; the scoreboard alone cannot show dropped catches.",
      );
      break;
    case "training_plan":
      coachingPrompts.push(
        "Propose a short warm-up, a skills block on batting/bowling control, and a coach-led review of the match.",
      );
      break;
    case "analyst_agent":
      coachingPrompts.push(
        "Check for incomplete or contradictory match evidence before drafting an intelligence report; no tools or external actions are executed.",
      );
      break;
    case "match_insights":
      coachingPrompts.push(
        "Review the scoring trend with the match scorer and note that a single snapshot cannot establish a change in momentum.",
      );
      break;
  }

  return {
    mode: "deterministic",
    headline:
      task === "training_plan" ? "Coach-led training preview" : "Evidence-based cricket preview",
    facts,
    coachingPrompts: [...new Set(coachingPrompts)],
    limitations,
    sourceUpdatedAt: match.updatedAt,
  };
}
