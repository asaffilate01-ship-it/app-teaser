import { useState, type FormEvent } from "react";
import { can, type PlatformRole } from "@/lib/platform";
import type {
  ConsentState,
  PlatformDashboardData,
  PlayerRecord,
  recordPlayerConsent,
} from "@/lib/platform-cloud";
import { Empty, OfficeCard, OfficeField, Pill } from "@/components/office/ui";

export type ConsentDecision = Parameters<typeof recordPlayerConsent>[0];
export type SafetyProps = {
  data: PlatformDashboardData;
  role: PlatformRole;
  onSave: (decision: ConsentDecision) => Promise<void>;
  practice?: boolean;
};

const choices: ConsentState[] = ["pending", "granted", "denied", "withdrawn"];

function ConsentSelect({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: ConsentState;
  onChange: (state: ConsentState) => void;
  disabled?: boolean;
}) {
  return (
    <OfficeField label={label}>
      <select
        className="scorer-input min-h-11"
        value={value}
        disabled={Boolean(disabled)}
        onChange={(event) => {
          const choice = choices.find((item) => item === event.target.value);
          if (choice) onChange(choice);
        }}
      >
        {choices.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
    </OfficeField>
  );
}

function ConsentForm({
  player,
  data,
  onSave,
  practice,
}: {
  player: PlayerRecord;
  data: PlatformDashboardData;
  onSave: SafetyProps["onSave"];
  practice: boolean;
}) {
  const [recording, setRecording] = useState<ConsentState>(player.consent?.recording ?? "pending");
  const [coaching, setCoaching] = useState<ConsentState>(
    player.consent?.coachingAnalysis ?? "pending",
  );
  const [highlights, setHighlights] = useState<ConsentState>(
    player.consent?.publicHighlights ?? "pending",
  );
  const [biometric, setBiometric] = useState<ConsentState>(
    player.isJunior ? "denied" : (player.consent?.biometricAnalysis ?? "denied"),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onSave({
        organisationId: data.organisationId,
        playerId: player.id,
        recording,
        coachingAnalysis: coaching,
        publicHighlights: highlights,
        biometricAnalysis: player.isJunior ? "denied" : biometric,
        notes: practice
          ? "Fictional consent decision for practice only"
          : "Updated in CricLume control centre",
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Consent decision could not be saved.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      <ConsentSelect label="Recording" value={recording} onChange={setRecording} disabled={busy} />
      <ConsentSelect label="Coaching AI" value={coaching} onChange={setCoaching} disabled={busy} />
      <ConsentSelect
        label="Public highlights"
        value={highlights}
        onChange={setHighlights}
        disabled={busy}
      />
      <ConsentSelect
        label="Biometric"
        value={biometric}
        onChange={setBiometric}
        disabled={busy || player.isJunior}
      />
      {error && (
        <p role="alert" className="text-sm sm:col-span-2 xl:col-span-4">
          {error}
        </p>
      )}
      <button
        disabled={busy}
        className="action-primary min-h-11 sm:col-span-2 xl:col-span-4 xl:justify-self-end"
      >
        Save consent decision
      </button>
    </form>
  );
}

export function SafeguardingWorkspace({ data, role, onSave, practice = false }: SafetyProps) {
  const [playerId, setPlayerId] = useState(data.players[0]?.id ?? "");
  const selected = data.players.find((player) => player.id === playerId);
  const manager = can(role, "safeguarding.manage");
  const pending = data.players.filter(
    (player) => !player.consent || player.consent.recording === "pending",
  ).length;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          [
            "Junior players",
            data.players.filter((player) => player.isJunior).length,
            "Restricted media defaults",
          ],
          ["Recording pending", pending, "Consent action required"],
          ["Retention due", data.videoCounts.retentionDue, "Assets due within 7 days"],
        ].map(([label, count, detail]) => (
          <div key={label} className="office-card space-y-2">
            <p className="office-label">{label}</p>
            <strong className="font-display text-3xl tabular-nums">{count}</strong>
            <p className="office-meta">{detail}</p>
          </div>
        ))}
      </div>
      {manager ? (
        <OfficeCard
          title="Record consent decision"
          description={
            practice
              ? "Record fictional decisions only; this does not grant real media or model permission."
              : "Each save creates a dated consent record; junior biometric identification remains denied."
          }
        >
          {data.players.length === 0 ? (
            <Empty>Register players before recording consent.</Empty>
          ) : (
            <div className="space-y-3">
              <OfficeField label="Player">
                <select
                  className="scorer-input min-h-11"
                  value={selected ? playerId : ""}
                  onChange={(event) => setPlayerId(event.target.value)}
                >
                  <option value="">Choose a player</option>
                  {data.players.map((player) => (
                    <option key={player.id} value={player.id}>
                      {player.name}
                      {player.isJunior ? " · junior" : ""}
                    </option>
                  ))}
                </select>
              </OfficeField>
              {selected && (
                <ConsentForm
                  key={selected.id + ":" + (selected.consent?.id ?? "none")}
                  player={selected}
                  data={data}
                  onSave={onSave}
                  practice={practice}
                />
              )}
            </div>
          )}
        </OfficeCard>
      ) : (
        <p className="office-meta">
          Your role can view available consent states, but cannot change safeguarding decisions.
        </p>
      )}
      <OfficeCard
        title="Consent register"
        description="Current effective recorded state for each loaded player."
      >
        <div className="grid gap-2 md:hidden">
          {data.players.map((player) => (
            <article key={player.id} className="rounded-lg border border-border p-3 space-y-2">
              <p className="font-semibold break-words">
                {player.name} {player.isJunior && <Pill>Junior</Pill>}
              </p>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                {[
                  ["Recording", player.consent?.recording ?? "pending"],
                  ["Coaching", player.consent?.coachingAnalysis ?? "pending"],
                  ["Highlights", player.consent?.publicHighlights ?? "pending"],
                  [
                    "Biometric",
                    player.isJunior ? "denied" : (player.consent?.biometricAnalysis ?? "denied"),
                  ],
                ].map(([label, state]) => (
                  <div key={label}>
                    <dt className="office-meta">{label}</dt>
                    <dd>{state}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
        <div
          className="hidden overflow-x-auto md:block"
          role="region"
          aria-label="Consent register"
          tabIndex={0}
        >
          <table className="w-full min-w-[620px] text-left text-xs">
            <thead>
              <tr>
                {["Player", "Junior", "Recording", "Coaching", "Highlights", "Biometric"].map(
                  (label) => (
                    <th key={label} scope="col" className="border-b border-border px-2 py-2">
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {data.players.map((player) => (
                <tr key={player.id} className="border-b border-border">
                  <th scope="row" className="px-2 py-3 text-left">
                    {player.name}
                  </th>
                  <td className="px-2">{player.isJunior ? "Yes" : "No"}</td>
                  <td className="px-2">{player.consent?.recording ?? "pending"}</td>
                  <td className="px-2">{player.consent?.coachingAnalysis ?? "pending"}</td>
                  <td className="px-2">{player.consent?.publicHighlights ?? "pending"}</td>
                  <td className="px-2">
                    {player.isJunior ? "denied" : (player.consent?.biometricAnalysis ?? "denied")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </OfficeCard>
    </div>
  );
}
