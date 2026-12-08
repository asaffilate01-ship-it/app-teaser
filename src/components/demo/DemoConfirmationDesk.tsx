import { useState } from "react";
import { can, type PlatformRole } from "@/lib/platform";
import {
  practiceConfirmationSide,
  type PracticeConfirmationRound,
} from "@/lib/demo-result-confirmations";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;

export function DemoConfirmationDesk({
  fixtureId,
  home,
  away,
  round,
  reviewed,
  role,
  dispatch,
}: {
  fixtureId: string;
  home: string;
  away: string;
  round: PracticeConfirmationRound | undefined;
  reviewed: boolean;
  role: PlatformRole;
  dispatch: Dispatch;
}) {
  const [reason, setReason] = useState("");
  const manager = can(role, "competition.manage");
  const side = practiceConfirmationSide(role);
  if (!round) {
    if (reviewed || !manager) return null;
    return (
      <div className="space-y-2 rounded-lg border border-border p-3">
        <p className="office-meta">
          Optional two-side practice handover. Once requested, both fictional representatives
          must confirm before a competition administrator can approve this result.
        </p>
        <button
          type="button"
          className="action-secondary min-h-11"
          onClick={() => dispatch("result:request-confirmations", fixtureId)}
        >
          Request both confirmations
        </button>
      </div>
    );
  }
  const responded = side ? round[side] : undefined;
  const mayReset = manager && !reviewed && !!(round.home || round.away);
  return (
    <section className="space-y-3 rounded-lg border border-border p-3">
      <h4 className="font-semibold">Two-side confirmation</h4>
      <p className="office-meta">
        Fictional home club admin and away team manager. A correction invalidates both decisions.
        These are training personas, not authenticated representatives of real clubs.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {(["home", "away"] as const).map((item) => {
          const decision = round[item];
          return (
            <div key={item} className="min-w-0 rounded-md border border-border p-2">
              <p className="office-meta">
                {item === "home" ? "Home club admin" : "Away team manager"}
              </p>
              <p className="break-words text-sm font-semibold">{item === "home" ? home : away}</p>
              <p className="text-sm">
                {decision?.status === "confirmed"
                  ? "Confirmed"
                  : decision?.status === "disputed"
                    ? "Disputed"
                    : "Awaiting confirmation"}
              </p>
              {decision?.reason && <p className="break-words text-sm">{decision.reason}</p>}
            </div>
          );
        })}
      </div>
      {side && !responded && !reviewed && (
        <div className="space-y-2">
          <button
            type="button"
            className="action-primary min-h-11"
            onClick={() => dispatch("result:confirm", fixtureId, round.round)}
          >
            Confirm {side} result
          </button>
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (
                reason.trim().length >= 3 &&
                dispatch("result:dispute", fixtureId, round.round, reason.trim())
              )
                setReason("");
            }}
          >
            <label className="block">
              <span className="office-label">Fictional dispute reason</span>
              <input
                className="scorer-input"
                minLength={3}
                maxLength={160}
                required
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
            <button
              type="submit"
              className="action-secondary min-h-11"
              disabled={reason.trim().length < 3}
            >
              Dispute {side} result
            </button>
          </form>
        </div>
      )}
      {mayReset && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              reason.trim().length >= 3 &&
              dispatch("result:reset-confirmations", fixtureId, round.round, reason.trim())
            )
              setReason("");
          }}
        >
          <label className="block">
            <span className="office-label">Fictional resolution or reset reason</span>
            <input
              className="scorer-input"
              minLength={3}
              maxLength={160}
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <button
            type="submit"
            className="action-secondary min-h-11"
            disabled={reason.trim().length < 3}
          >
            Request fresh confirmations
          </button>
        </form>
      )}
    </section>
  );
}
