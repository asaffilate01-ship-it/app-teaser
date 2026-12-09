import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { collectVerifiedDashboardPages } from "@/lib/dashboard-load";
import { filterPointAdjustments, pointsAdjustmentInput } from "@/lib/league-administration";
import { MinusCircle, PlusCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface AdjustmentRow {
  id: string;
  team_id: string;
  points: number;
  reason: string;
  created_at: string;
}

/**
 * Points the league adds or takes away (late result, unregistered player, conceded match…).
 * Everyone who can see the table sees the list; the database only lets the league's owner or
 * league admins add or remove one.
 */
type PointAdjustmentProps = {
  competitionId: string;
  teamIds: string[];
  teamName: (id: string | null) => string;
  canManage: boolean;
  onChanged: () => void;
};

export function PointAdjustments(props: PointAdjustmentProps) {
  return <ScopedPointAdjustments key={`${props.competitionId}:${props.canManage}`} {...props} />;
}

function ScopedPointAdjustments({
  competitionId,
  teamIds,
  teamName,
  canManage,
  onChanged,
}: PointAdjustmentProps) {
  const [rows, setRows] = useState<AdjustmentRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState("");
  const [limit, setLimit] = useState(12);
  const scope = useRef({ active: false, revision: 0, writing: false });
  const [teamId, setTeamId] = useState("");
  const [points, setPoints] = useState("-1");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const current = scope.current;
    if (!current.active) return;
    const revision = ++current.revision;
    const valid = () => current.active && revision === current.revision;
    setLoading(true);
    setError("");
    try {
      const next = await collectVerifiedDashboardPages<AdjustmentRow>((from, to) =>
        supabase
          .from("competition_point_adjustments")
          .select("id,team_id,points,reason,created_at", { count: "exact" })
          .eq("competition_id", competitionId)
          .order("created_at")
          .order("id")
          .range(from, to),
      );
      if (valid()) setRows(next);
    } catch {
      if (valid()) {
        setRows(null);
        setError("Points changes could not be verified. Refresh before making changes.");
      }
    } finally {
      if (valid()) setLoading(false);
    }
  }, [competitionId]);

  useEffect(() => {
    const current = scope.current;
    current.active = true;
    void load();
    return () => {
      current.active = false;
      current.revision += 1;
    };
  }, [load]);

  const write = async (action: () => Promise<void>, message: string, clear?: () => void) => {
    const current = scope.current;
    if (!canManage || !current.active || current.writing || loading || rows === null) return;
    current.writing = true;
    setBusy(true);
    try {
      await action();
      if (!current.active) return;
      toast.success(message);
      clear?.();
      onChanged();
    } catch {
      if (current.active)
        toast.error("The change could not be confirmed. Check the register before retrying.");
    } finally {
      if (current.active) {
        await load();
        setBusy(false);
      }
      current.writing = false;
    }
  };

  const add = (event: FormEvent) => {
    event.preventDefault();
    const input = pointsAdjustmentInput(teamId, points, reason, teamIds);
    if (!input) return void toast.error("Choose an eligible team, valid half-points and a reason.");
    void write(
      async () => {
        const { data: auth, error: authError } = await supabase.auth.getUser();
        if (authError || !auth.user || !scope.current.active)
          throw new Error("Account unavailable");
        const { error } = await supabase
          .from("competition_point_adjustments")
          .insert({
            competition_id: competitionId,
            team_id: input.teamId,
            points: input.points,
            reason: input.reason,
            created_by: auth.user.id,
          })
          .select("id")
          .single();
        if (error) throw error;
      },
      "Points adjustment recorded.",
      () => setReason(""),
    );
  };

  const remove = (row: AdjustmentRow) => {
    if (!canManage || !rows?.some((item) => item.id === row.id)) return;
    if (!window.confirm("Remove this recorded points adjustment?")) return;
    void write(async () => {
      const { error } = await supabase
        .from("competition_point_adjustments")
        .delete()
        .eq("competition_id", competitionId)
        .eq("id", row.id)
        .select("id")
        .single();
      if (error) throw error;
    }, "Points adjustment removed.");
  };

  const filtered = filterPointAdjustments(rows ?? [], teamFilter, search);
  if (rows?.length === 0 && !canManage && !loading && !error) return null;
  return (
    <section className="broadcast-panel space-y-3 p-4" aria-label="Points added or deducted">
      <div>
        <p className="panel-kicker">Points changes</p>
        <p className="text-xs text-slate-400">
          Deductions and awards made by the league. They're already inside the points above.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="action-secondary min-h-11"
          disabled={busy || loading}
          onClick={() => void load()}
        >
          {loading ? "Checking adjustments…" : "Refresh adjustments"}
        </button>
        <p role="status" className="text-xs text-muted-foreground">
          {rows ? rows.length + " loaded adjustments" : "Register not verified"}
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {rows && rows.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="grid gap-1 text-xs">
            Filter by team
            <select
              value={teamFilter}
              className="scorer-input min-h-11 w-full"
              onChange={(event) => {
                setTeamFilter(event.target.value);
                setLimit(12);
              }}
            >
              <option value="">All teams</option>
              {[...new Set(rows.map((row) => row.team_id))].map((id) => (
                <option key={id} value={id}>
                  {teamName(id)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs">
            Find reason
            <input
              type="search"
              value={search}
              className="scorer-input min-h-11 w-full"
              onChange={(event) => {
                setSearch(event.target.value);
                setLimit(12);
              }}
            />
          </label>
        </div>
      )}
      {filtered.length > 0 ? (
        <ul className="space-y-1.5">
          {filtered.slice(0, limit).map((row) => (
            <li key={row.id} className="office-row">
              <span className="min-w-0">
                <strong className={row.points < 0 ? "text-rose-300" : "text-emerald-300"}>
                  {row.points > 0 ? "+" : ""}
                  {row.points} pts
                </strong>{" "}
                {teamName(row.team_id)}
                <span className="block text-xs text-slate-400">{row.reason}</span>
              </span>
              {canManage && (
                <button
                  type="button"
                  className="app-chip-button"
                  aria-label={`Remove points change for ${teamName(row.team_id)}`}
                  disabled={busy || loading}
                  onClick={() => remove(row)}
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">
          {rows === null
            ? "Awaiting verified records."
            : rows.length
              ? "No matching points changes."
              : "No points changes."}
        </p>
      )}
      {filtered.length > limit && (
        <button
          type="button"
          className="action-secondary min-h-11 w-full"
          onClick={() => setLimit((value) => value + 12)}
        >
          Show more adjustments
        </button>
      )}
      {canManage && (
        <form onSubmit={add} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[1fr_7rem_2fr_auto]">
          <select
            className="scorer-input min-h-11 w-full"
            aria-label="Team"
            value={teamId}
            onChange={(event) => setTeamId(event.target.value)}
          >
            <option value="">Team…</option>
            {teamIds.map((id) => (
              <option key={id} value={id}>
                {teamName(id)}
              </option>
            ))}
          </select>
          <input
            className="scorer-input min-h-11 w-full"
            aria-label="Points (minus to deduct)"
            type="number"
            step="0.5"
            min="-100"
            max="100"
            value={points}
            onChange={(event) => setPoints(event.target.value)}
          />
          <input
            className="scorer-input min-h-11 w-full"
            aria-label="Reason"
            maxLength={300}
            placeholder="Reason, e.g. unregistered player v Riverside"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <button className="action-primary min-h-11" disabled={busy || loading || rows === null}>
            {Number(points) < 0 ? (
              <MinusCircle className="size-4" />
            ) : (
              <PlusCircle className="size-4" />
            )}{" "}
            Save
          </button>
        </form>
      )}
    </section>
  );
}
