import type { PlatformRole } from "./platform.ts";

export type PracticeSide = "home" | "away";
export type PracticeConfirmationDecision = {
  status: "confirmed" | "disputed";
  reason: string;
};
export type PracticeConfirmationRound = {
  round: string;
  home?: PracticeConfirmationDecision;
  away?: PracticeConfirmationDecision;
};

/** Separate fictional representatives, not verified real club identities. */
export function practiceConfirmationSide(role: PlatformRole): PracticeSide | null {
  return role === "club_admin" ? "home" : role === "team_manager" ? "away" : null;
}

export function practiceConfirmationsComplete(round: PracticeConfirmationRound | undefined) {
  return round?.home?.status === "confirmed" && round.away?.status === "confirmed";
}
