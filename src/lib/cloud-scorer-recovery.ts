/** A normalized score row is not a complete scorer snapshot. Never guess the
 * next batter, strike, retirements or rule-specific deductions from a last ball.
 * Row reconstruction is reserved for a pristine first innings only.
 */
export class ScorerRecoveryError extends Error {
  constructor(
    message = "A complete cloud scoring snapshot is required for this match. Keep device data and request lead-scorer review.",
  ) {
    super(message);
    this.name = "ScorerRecoveryError";
  }
}

interface InitialInnings {
  innings_number: number;
  status: string;
  runs: number;
  wickets: number;
  legal_balls: number;
  target: number | null;
  batting_team_id: string;
  bowling_team_id: string;
}

export function assertInitialScorerRecovery(input: {
  status: string;
  home: string;
  away: string;
  innings: readonly InitialInnings[];
  deliveryCount: number;
  state: unknown;
}): void {
  const fail = () => {
    throw new ScorerRecoveryError();
  };
  if (
    !["draft", "scheduled", "live"].includes(input.status) ||
    !input.home ||
    !input.away ||
    input.home === input.away ||
    input.deliveryCount !== 0 ||
    input.innings.length !== 1
  )
    fail();
  const innings = input.innings[0]!;
  if (
    innings.innings_number !== 1 ||
    !["not_started", "live"].includes(innings.status) ||
    innings.runs !== 0 ||
    innings.wickets !== 0 ||
    innings.legal_balls !== 0 ||
    innings.target !== null ||
    innings.batting_team_id === innings.bowling_team_id ||
    ![input.home, input.away].includes(innings.batting_team_id) ||
    ![input.home, input.away].includes(innings.bowling_team_id)
  )
    fail();
  if (!input.state || typeof input.state !== "object" || Array.isArray(input.state)) fail();
  const state = input.state as Record<string, unknown>;
  if (
    (state["runs"] !== undefined && state["runs"] !== 0) ||
    (state["wickets"] !== undefined && state["wickets"] !== 0) ||
    (state["overs"] !== undefined && state["overs"] !== "0.0") ||
    (state["inningsNumber"] !== undefined && state["inningsNumber"] !== 1) ||
    (state["battingTeamId"] !== undefined && state["battingTeamId"] !== innings.batting_team_id) ||
    (state["recent"] !== undefined &&
      (!Array.isArray(state["recent"]) || state["recent"].length !== 0)) ||
    state["target"] != null ||
    state["result"] != null ||
    state["rain"] != null ||
    state["days"] != null ||
    state["stoppage"] != null ||
    state["declared"] === true ||
    state["superOver"] === true ||
    state["followOn"] === true
  )
    fail();
  if (state["progress"] !== undefined) {
    const progress = state["progress"];
    if (!Array.isArray(progress) || progress.length !== 1) fail();
    const first = (progress as unknown[])[0];
    if (!first || typeof first !== "object" || Array.isArray(first)) fail();
    const row = first as Record<string, unknown>;
    if (
      row["battingTeamId"] !== innings.batting_team_id ||
      row["superOver"] === true ||
      !Array.isArray(row["overs"]) ||
      row["overs"].length !== 0
    )
      fail();
  }
}

/** An online recovery failure must not silently enable edits on a stale local score. */
export function scorerRecoveryConflict(reason: unknown, online: boolean): string | null {
  if (!online && !(reason instanceof ScorerRecoveryError)) return null;
  return reason instanceof Error
    ? reason.message
    : "The cloud scoring history could not be verified.";
}
