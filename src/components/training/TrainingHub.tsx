import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  CalendarPlus,
  Check,
  Dumbbell,
  LoaderCircle,
  MessageSquareText,
  Plus,
  RefreshCw,
  Target,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { getCloudClient } from "@/lib/cloud";
import { can, type PlatformRole } from "@/lib/platform";
import type { PlatformDashboardData } from "@/lib/platform-cloud";
import {
  attendanceRate,
  drillLibrary,
  fitnessProgress,
  fitnessTest,
  fitnessTests,
  planMinutes,
  type Drill,
} from "@/lib/training";
import { Empty, OfficeCard, OfficeField, Pill, day, fromLocal, when } from "@/components/office/ui";
import { collectVerifiedDashboardPages } from "@/lib/dashboard-load";
import {
  filterTrainingSessions,
  recordedAttendance,
  trainingSessionStatus,
  trainingSquad,
  type TrainingSessionFilter,
} from "@/lib/training-workspace";

interface Session {
  id: string;
  team_id: string | null;
  title: string;
  starts_at: string;
  location: string | null;
  focus: string | null;
  plan: { drillId?: string; name: string; minutes: number; notes?: string }[];
  cancelled_at: string | null;
}
interface Attendance {
  session_id: string;
  player_id: string;
  status: string;
  effort: number | null;
}
interface Goal {
  id: string;
  player_id: string;
  title: string;
  detail: string | null;
  target_date: string | null;
  status: string;
  progress: number;
}
interface Feedback {
  id: string;
  player_id: string;
  author_id: string;
  kind: string;
  body: string;
  rating: number | null;
  created_at: string;
}
interface Fitness {
  id: string;
  player_id: string;
  test: string;
  value: number;
  recorded_on: string;
}

type Props = { organisationId: string; role: PlatformRole; club: PlatformDashboardData };

async function mustReceipt(
  request: PromiseLike<{ data: unknown; error: { message: string } | null }>,
) {
  const { data, error } = await request;
  if (error) throw new Error(error.message);
  if (!data) throw new Error("The change could not be confirmed. Refresh before retrying.");
}

/** Coaching: training sessions with a drill plan, attendance, and each player's goals, feedback and fitness. */
export function TrainingHub({ organisationId, role, club }: Props) {
  const coach = can(role, "events.manage");
  const [tab, setTab] = useState<"sessions" | "players">("sessions");
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [teamId, setTeamId] = useState("all");
  const [status, setStatus] = useState<TrainingSessionFilter>("all");
  const [limit, setLimit] = useState(12);
  const active = useRef(false);
  const generation = useRef(0);
  const lock = useRef(false);
  const ready = useRef(false);
  const db = getCloudClient();

  const load = useCallback(async () => {
    const request = ++generation.current;
    const current = () => active.current && request === generation.current;
    ready.current = false;
    setRefreshing(true);
    try {
      const since = new Date(Date.now() - 120 * 86_400_000).toISOString();
      const rows = await collectVerifiedDashboardPages((from, to) =>
        db
          .from("training_sessions")
          .select("id,team_id,title,starts_at,location,focus,plan,cancelled_at", { count: "exact" })
          .eq("organisation_id", organisationId)
          .gte("starts_at", since)
          .order("starts_at")
          .order("id")
          .range(from, to),
      );
      const marks: Attendance[] = [];
      for (let offset = 0; offset < rows.length; offset += 80) {
        if (!current()) return;
        const ids = rows.slice(offset, offset + 80).map((row) => row.id);
        const batch = await collectVerifiedDashboardPages(async (from, to) => {
          const result = await db
            .from("training_attendance")
            .select("session_id,player_id,status,effort", { count: "exact" })
            .eq("organisation_id", organisationId)
            .in("session_id", ids)
            .order("session_id")
            .order("player_id")
            .range(from, to);
          return {
            ...result,
            data:
              result.data?.map((row) => ({
                ...row,
                id: JSON.stringify([row.session_id, row.player_id]),
              })) ?? null,
          };
        });
        marks.push(...batch);
      }
      if (!current()) return;
      setSessions(rows as unknown as Session[]);
      setAttendance(marks);
      setError(null);
      ready.current = true;
    } catch {
      if (!current()) return;
      setError("Training records could not be verified. Refresh before making changes.");
    } finally {
      if (current()) setRefreshing(false);
    }
  }, [db, organisationId]);
  useEffect(() => {
    active.current = true;
    void load();
    return () => {
      active.current = false;
      generation.current += 1;
      ready.current = false;
    };
  }, [load]);

  const run = async (action: () => Promise<void>, done: string): Promise<boolean> => {
    if (!active.current || lock.current || !ready.current) return false;
    lock.current = true;
    setSaving(true);
    try {
      await action();
      if (!active.current) return false;
      toast.success(done);
      await load();
      return active.current;
    } catch (reason) {
      if (active.current) {
        toast.error(reason instanceof Error ? reason.message : "That didn't work.");
        await load();
      }
      return false;
    } finally {
      lock.current = false;
      if (active.current) setSaving(false);
    }
  };
  const disabled = saving || refreshing || Boolean(error);
  const now = Date.now();
  const filtered = filterTrainingSessions(sessions ?? [], club.teams, search, teamId, status, now);
  const upcoming = (sessions ?? []).filter((row) => trainingSessionStatus(row, now) === "upcoming");

  return (
    <div className="space-y-4">
      <div className="broadcast-panel space-y-2 p-4 sm:p-5">
        <p className="panel-kicker">Training &amp; coaching</p>
        <h2 className="text-2xl font-bold tracking-tight">Sessions, goals and progress</h2>
        <p className="office-meta">
          Plan sessions from the drill library, take attendance, and keep each player's goals,
          feedback and fitness tests in one timeline.
        </p>
        <p className="office-meta">Sessions from the last 120 days and future dates.</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold" role="status">
            {sessions && !error ? `${upcoming.length} upcoming sessions` : "Schedule not verified"}
          </span>
          <button
            type="button"
            className="action-secondary min-h-11"
            disabled={saving || refreshing}
            onClick={() => void load()}
          >
            <RefreshCw
              className={`size-4 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />{" "}
            Refresh
          </button>
        </div>
      </div>
      <div className="office-tabs" role="tablist" aria-label="Training">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "sessions"}
          className="office-tab"
          onClick={() => setTab("sessions")}
        >
          <CalendarPlus className="size-4" /> Sessions
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "players"}
          className="office-tab"
          onClick={() => setTab("players")}
        >
          <Target className="size-4" /> Players
        </button>
      </div>
      {error && (
        <p className="office-meta" role="alert">
          {error}
        </p>
      )}
      {!sessions && !error && (
        <p className="office-meta flex items-center gap-2">
          <LoaderCircle className="size-4 animate-spin" /> Loading training…
        </p>
      )}
      {sessions && tab === "sessions" && (
        <div className="space-y-4">
          {coach && (
            <NewSession
              club={club}
              disabled={disabled}
              onAdd={(row) =>
                run(
                  () =>
                    mustReceipt(
                      db
                        .from("training_sessions")
                        .insert({ ...row, organisation_id: organisationId })
                        .select("id")
                        .single(),
                    ),
                  "Session planned",
                )
              }
            />
          )}
          {sessions.length === 0 && (
            <Empty>No training sessions yet.{coach ? " Plan one above." : ""}</Empty>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <OfficeField label="Search sessions">
              <input
                type="search"
                className="scorer-input min-h-11"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setLimit(12);
                }}
              />
            </OfficeField>
            <OfficeField label="Team">
              <select
                className="scorer-input min-h-11"
                value={teamId}
                onChange={(event) => {
                  setTeamId(event.target.value);
                  setLimit(12);
                }}
              >
                <option value="all">All teams</option>
                <option value="whole-club">Whole club</option>
                {club.teams
                  .filter((team) => !team.external)
                  .map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
              </select>
            </OfficeField>
            <OfficeField label="Session status">
              <select
                className="scorer-input min-h-11"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value as TrainingSessionFilter);
                  setLimit(12);
                }}
              >
                <option value="all">All sessions</option>
                <option value="upcoming">Upcoming</option>
                <option value="past">Past</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </OfficeField>
          </div>
          <p className="office-meta" role="status">
            Showing {Math.min(limit, filtered.length)} of {filtered.length} matching loaded
            sessions.
          </p>
          {sessions.length > 0 && !filtered.length && (
            <Empty>No sessions match these filters.</Empty>
          )}
          {filtered.slice(0, limit).map((session) => (
            <SessionCard
              key={session.id}
              session={session}
              club={club}
              coach={coach}
              disabled={disabled}
              attendance={attendance.filter((a) => a.session_id === session.id)}
              onMark={(playerId, status) =>
                run(
                  () =>
                    mustReceipt(
                      db
                        .from("training_attendance")
                        .upsert({
                          session_id: session.id,
                          organisation_id: organisationId,
                          player_id: playerId,
                          status,
                          updated_at: new Date().toISOString(),
                        })
                        .select("session_id,player_id,status")
                        .single(),
                    ),
                  "Attendance saved",
                )
              }
              onCancel={() =>
                run(
                  () =>
                    mustReceipt(
                      db
                        .from("training_sessions")
                        .update({ cancelled_at: new Date().toISOString() })
                        .eq("id", session.id)
                        .eq("organisation_id", organisationId)
                        .select("id")
                        .single(),
                    ),
                  "Session cancelled",
                )
              }
              onDelete={() =>
                run(
                  () =>
                    mustReceipt(
                      db
                        .from("training_sessions")
                        .delete()
                        .eq("id", session.id)
                        .eq("organisation_id", organisationId)
                        .select("id")
                        .single(),
                    ),
                  "Session removed",
                )
              }
            />
          ))}
          {filtered.length > limit && (
            <button
              type="button"
              className="action-secondary min-h-11"
              onClick={() => setLimit((n) => n + 12)}
            >
              Show more sessions
            </button>
          )}
        </div>
      )}
      {sessions && !error && tab === "players" && (
        <PlayerDevelopment
          organisationId={organisationId}
          club={club}
          coach={coach}
          attendance={attendance}
          sessions={sessions}
        />
      )}
    </div>
  );
}

function NewSession({
  club,
  onAdd,
  disabled,
}: {
  club: PlatformDashboardData;
  disabled: boolean;
  onAdd: (row: Record<string, unknown>) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("Nets");
  const [startsAt, setStartsAt] = useState("");
  const [teamId, setTeamId] = useState("");
  const [location, setLocation] = useState("");
  const [focus, setFocus] = useState("");
  const [plan, setPlan] = useState<Drill[]>([]);
  if (!open)
    return (
      <button
        type="button"
        className="action-primary"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <Plus className="size-4" /> Plan a session
      </button>
    );
  const save = async () => {
    const iso = fromLocal(startsAt);
    if (!iso || title.trim().length < 2) {
      toast.error("Add a title and a start time.");
      return;
    }
    const saved = await onAdd({
      title: title.trim(),
      starts_at: iso,
      team_id: teamId || null,
      location: location.trim() || null,
      focus: focus.trim() || null,
      plan: plan.map((d) => ({ drillId: d.id, name: d.name, minutes: d.minutes })),
    });
    if (saved) {
      setOpen(false);
      setPlan([]);
    }
  };
  return (
    <OfficeCard
      title="Plan a session"
      description={`${plan.length} drills · ${planMinutes(plan)} minutes`}
      action={
        <button type="button" className="app-chip-button" onClick={() => setOpen(false)}>
          <X className="size-4" />
        </button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <OfficeField label="Title">
          <input
            className="scorer-input"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </OfficeField>
        <OfficeField label="Starts">
          <input
            type="datetime-local"
            className="scorer-input"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
          />
        </OfficeField>
        <OfficeField label="Team">
          <select
            className="scorer-input"
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
          >
            <option value="">Whole club</option>
            {club.teams
              .filter((t) => !t.external)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
        </OfficeField>
        <OfficeField label="Where">
          <input
            className="scorer-input"
            maxLength={200}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Indoor school, nets 1–3"
          />
        </OfficeField>
        <OfficeField label="Focus" className="sm:col-span-2">
          <input
            className="scorer-input"
            maxLength={200}
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
            placeholder="Death bowling and running between the wickets"
          />
        </OfficeField>
      </div>
      <p className="office-label mt-4">Drill library — tap to add</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {drillLibrary.map((drill) => (
          <button
            key={drill.id}
            type="button"
            className="app-chip-button"
            title={drill.detail}
            onClick={() => setPlan((p) => (p.length >= 30 ? p : [...p, drill]))}
          >
            <Plus className="size-3" /> {drill.name}{" "}
            <span className="text-[10px] text-muted-foreground">{drill.minutes}′</span>
          </button>
        ))}
      </div>
      {plan.length > 0 && (
        <ol className="mt-3 space-y-1">
          {plan.map((drill, index) => (
            <li
              key={`${drill.id}-${index}`}
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm"
            >
              <span className="w-5 text-xs text-muted-foreground">{index + 1}</span>
              <span className="flex-1">
                {drill.name} <small className="text-muted-foreground">· {drill.skill}</small>
              </span>
              <span className="text-xs tabular-nums">{drill.minutes} min</span>
              <button
                type="button"
                aria-label={`Remove ${drill.name}`}
                onClick={() => setPlan((p) => p.filter((_, i) => i !== index))}
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ol>
      )}
      <button
        type="button"
        className="action-primary mt-3"
        disabled={disabled}
        onClick={() => void save()}
      >
        <Check className="size-4" /> Save session
      </button>
    </OfficeCard>
  );
}

const statuses = ["present", "late", "absent", "excused"] as const;

function SessionCard({
  session,
  club,
  coach,
  disabled,
  attendance,
  onMark,
  onCancel,
  onDelete,
}: {
  session: Session;
  club: PlatformDashboardData;
  coach: boolean;
  disabled: boolean;
  attendance: Attendance[];
  onMark: (playerId: string, status: string) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const team = club.teams.find((t) => t.id === session.team_id);
  const squad = trainingSquad(club.players, club.teams, session.team_id);
  const present = attendance.filter((a) => a.status === "present" || a.status === "late").length;
  return (
    <OfficeCard
      title={session.title}
      description={`${when(session.starts_at)}${session.location ? ` · ${session.location}` : ""}${team ? ` · ${team.name}` : session.team_id ? " · Team unavailable" : " · Whole club"}`}
      action={
        session.cancelled_at ? (
          <Pill tone="bad">Cancelled</Pill>
        ) : (
          <Pill>{present} recorded present/late</Pill>
        )
      }
    >
      {!squad && <p className="office-meta">Team unavailable; attendance register is locked.</p>}
      {session.focus && <p className="office-meta mb-2">Focus: {session.focus}</p>}
      {session.plan.length > 0 && (
        <ol className="mb-3 flex flex-wrap gap-1.5">
          {session.plan.map((item, index) => (
            <li key={index} className="office-pill">
              <Timer className="size-3" /> {item.name} · {item.minutes}′
            </li>
          ))}
        </ol>
      )}
      {coach && !session.cancelled_at && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="action-secondary"
            disabled={disabled || !squad}
            onClick={() => setOpen(!open)}
          >
            {open ? "Hide register" : "Take attendance"}
          </button>
          <button
            type="button"
            className="app-chip-button"
            disabled={disabled}
            onClick={() => window.confirm("Cancel this session?") && onCancel()}
          >
            Cancel session
          </button>
          <button
            type="button"
            className="app-chip-button"
            disabled={disabled}
            aria-label="Remove session"
            onClick={() => window.confirm("Remove this session and its register?") && onDelete()}
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      )}
      {open && squad && !session.cancelled_at && (
        <ul className="mt-3 space-y-1.5">
          {squad.map((player) => {
            const mark = attendance.find((a) => a.player_id === player.id)?.status;
            return (
              <li
                key={player.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-1.5"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{player.name}</span>
                {statuses.map((status) => (
                  <button
                    key={status}
                    type="button"
                    className="app-chip-button capitalize"
                    disabled={disabled}
                    aria-pressed={mark === status}
                    onClick={() => onMark(player.id, status)}
                  >
                    {status}
                  </button>
                ))}
              </li>
            );
          })}
          {squad.length === 0 && <Empty>No players in this team yet.</Empty>}
        </ul>
      )}
    </OfficeCard>
  );
}

function PlayerDevelopment({
  organisationId,
  club,
  coach,
  attendance,
  sessions,
}: {
  organisationId: string;
  club: PlatformDashboardData;
  coach: boolean;
  attendance: Attendance[];
  sessions: Session[];
}) {
  const [playerId, setPlayerId] = useState(club.players[0]?.id ?? "");
  const selected = club.players.find((player) => player.id === playerId);
  return (
    <div className="space-y-4">
      <OfficeField label="Player">
        <select
          className="scorer-input min-h-11 max-w-sm"
          value={selected ? playerId : ""}
          onChange={(event) => setPlayerId(event.target.value)}
        >
          <option value="">Choose a player</option>
          {club.players.map((player) => (
            <option key={player.id} value={player.id}>
              {player.name}
            </option>
          ))}
        </select>
      </OfficeField>
      {selected ? (
        <PlayerRecordPanel
          key={`${organisationId}:${playerId}`}
          organisationId={organisationId}
          playerId={playerId}
          coach={coach}
          attendance={attendance}
          sessions={sessions}
        />
      ) : (
        <Empty>Select an available player to review development.</Empty>
      )}
    </div>
  );
}

function PlayerRecordPanel({
  organisationId,
  playerId,
  coach,
  attendance,
  sessions,
}: {
  organisationId: string;
  playerId: string;
  coach: boolean;
  attendance: Attendance[];
  sessions: Session[];
}) {
  const db = getCloudClient();
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState(false);
  const [saving, setSaving] = useState(false);
  const active = useRef(false);
  const generation = useRef(0);
  const lock = useRef(false);
  const ready = useRef(false);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [fitness, setFitness] = useState<Fitness[]>([]);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalDate, setGoalDate] = useState("");
  const [note, setNote] = useState("");
  const [kind, setKind] = useState<"coach" | "self">(coach ? "coach" : "self");
  const [testId, setTestId] = useState(fitnessTests[0]!.id);
  const [value, setValue] = useState("");

  const load = useCallback(async () => {
    const request = ++generation.current;
    const current = () => active.current && generation.current === request;
    ready.current = false;
    setLoading(true);
    try {
      const [g, f, x] = await Promise.all([
        collectVerifiedDashboardPages((from, to) =>
          db
            .from("player_goals")
            .select("id,player_id,title,detail,target_date,status,progress", { count: "exact" })
            .eq("organisation_id", organisationId)
            .eq("player_id", playerId)
            .order("created_at", { ascending: false })
            .order("id")
            .range(from, to),
        ),
        collectVerifiedDashboardPages((from, to) =>
          db
            .from("player_feedback")
            .select("id,player_id,author_id,kind,body,rating,created_at", { count: "exact" })
            .eq("organisation_id", organisationId)
            .eq("player_id", playerId)
            .order("created_at", { ascending: false })
            .order("id")
            .range(from, to),
        ),
        collectVerifiedDashboardPages((from, to) =>
          db
            .from("fitness_results")
            .select("id,player_id,test,value,recorded_on", { count: "exact" })
            .eq("organisation_id", organisationId)
            .eq("player_id", playerId)
            .order("recorded_on")
            .order("id")
            .range(from, to),
        ),
      ]);
      if (!current()) return;
      setGoals(g as Goal[]);
      setFeedback(f as Feedback[]);
      setFitness(x as Fitness[]);
      setFailure(false);
      ready.current = true;
    } catch {
      if (current()) {
        setFailure(true);
        setGoals([]);
        setFeedback([]);
        setFitness([]);
      }
    } finally {
      if (current()) setLoading(false);
    }
  }, [db, organisationId, playerId]);
  useEffect(() => {
    active.current = true;
    void load();
    return () => {
      active.current = false;
      generation.current += 1;
      ready.current = false;
    };
  }, [load]);

  const run = async (action: () => Promise<void>, done: string): Promise<boolean> => {
    if (!active.current || lock.current || !ready.current) return false;
    lock.current = true;
    setSaving(true);
    try {
      await action();
      if (!active.current) return false;
      toast.success(done);
      await load();
      return active.current;
    } catch (reason) {
      if (active.current) {
        toast.error(reason instanceof Error ? reason.message : "Change could not be confirmed.");
      }
      return false;
    } finally {
      lock.current = false;
      if (active.current) setSaving(false);
    }
  };
  const rate = attendanceRate(
    recordedAttendance(
      attendance.filter((row) => row.player_id === playerId),
      sessions,
      Date.now(),
    ),
  );
  const disabled = saving || loading || failure;
  const tests = useMemo(() => [...new Set(fitness.map((f) => f.test))], [fitness]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="office-meta" role="status">
          {loading
            ? "Loading player records…"
            : failure
              ? "Records unavailable"
              : "Player records loaded"}
        </p>
        <button
          type="button"
          className="action-secondary min-h-11"
          disabled={saving || loading}
          onClick={() => void load()}
        >
          Refresh player records
        </button>
      </div>
      {failure && (
        <p role="alert" className="office-meta">
          Goals, feedback or fitness records could not be verified. Refresh to continue.
        </p>
      )}
      {!loading && !failure && (
        <div className="grid gap-4 lg:grid-cols-2">
          <OfficeCard
            title="Goals"
            description={
              rate == null
                ? "No training attendance yet"
                : `Attendance ${rate}% of eligible recorded marks`
            }
          >
            <ul className="space-y-2">
              {goals.map((goal) => (
                <li key={goal.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-sm">{goal.title}</strong>
                    <Pill
                      tone={
                        goal.status === "achieved"
                          ? "good"
                          : goal.status === "dropped"
                            ? "bad"
                            : "warn"
                      }
                    >
                      {goal.status}
                    </Pill>
                  </div>
                  {goal.target_date && <p className="office-meta">By {day(goal.target_date)}</p>}
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      disabled={disabled}
                      type="range"
                      min={0}
                      max={100}
                      step={10}
                      value={goal.progress}
                      aria-label="Progress"
                      className="flex-1"
                      onChange={(e) =>
                        void run(
                          () =>
                            mustReceipt(
                              db
                                .from("player_goals")
                                .update({
                                  progress: Number(e.target.value),
                                  status: Number(e.target.value) === 100 ? "achieved" : goal.status,
                                  updated_at: new Date().toISOString(),
                                })
                                .eq("id", goal.id)
                                .eq("organisation_id", organisationId)
                                .eq("player_id", playerId)
                                .select("id")
                                .single(),
                            ),
                          "Progress saved",
                        )
                      }
                    />
                    <span className="w-10 text-right text-xs tabular-nums">{goal.progress}%</span>
                  </div>
                </li>
              ))}
              {goals.length === 0 && <Empty>No goals yet.</Empty>}
            </ul>
            <form
              className="mt-3 flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (goalTitle.trim().length < 2) return;
                void run(
                  () =>
                    mustReceipt(
                      db
                        .from("player_goals")
                        .insert({
                          organisation_id: organisationId,
                          player_id: playerId,
                          title: goalTitle.trim(),
                          target_date: goalDate || null,
                        })
                        .select("id")
                        .single(),
                    ),
                  "Goal added",
                ).then((saved) => {
                  if (saved) setGoalTitle("");
                });
              }}
            >
              <input
                className="scorer-input min-w-0 flex-1"
                maxLength={140}
                placeholder="e.g. Score a fifty this season"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
              />
              <input
                type="date"
                className="scorer-input w-auto"
                value={goalDate}
                onChange={(e) => setGoalDate(e.target.value)}
                aria-label="Target date"
              />
              <button className="action-secondary" disabled={disabled}>
                <Plus className="size-4" /> Goal
              </button>
            </form>
          </OfficeCard>
          <OfficeCard
            title="Feedback timeline"
            description="Coach notes and the player's own reviews"
          >
            <form
              className="mb-3 space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (note.trim().length < 2) return;
                void run(
                  () =>
                    mustReceipt(
                      db
                        .from("player_feedback")
                        .insert({
                          organisation_id: organisationId,
                          player_id: playerId,
                          kind,
                          body: note.trim(),
                        })
                        .select("id")
                        .single(),
                    ),
                  "Saved",
                ).then((saved) => {
                  if (saved) setNote("");
                });
              }}
            >
              <div className="flex gap-1.5">
                {coach && (
                  <button
                    type="button"
                    className="app-chip-button"
                    aria-pressed={kind === "coach"}
                    onClick={() => setKind("coach")}
                  >
                    Coach note
                  </button>
                )}
                <button
                  type="button"
                  className="app-chip-button"
                  aria-pressed={kind === "self"}
                  onClick={() => setKind("self")}
                >
                  Self-review
                </button>
              </div>
              <textarea
                className="scorer-input min-h-20"
                maxLength={2000}
                placeholder={
                  kind === "coach"
                    ? "What went well, what to work on next"
                    : "How did it go? What will you try next time?"
                }
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <button className="action-secondary" disabled={disabled}>
                <MessageSquareText className="size-4" /> Add
              </button>
            </form>
            <ul className="space-y-2">
              {feedback.map((item) => (
                <li key={item.id} className="rounded-lg border border-border p-3 text-sm">
                  <p className="office-meta">
                    {item.kind === "coach" ? "Coach" : "Self-review"} · {day(item.created_at)}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap">{item.body}</p>
                </li>
              ))}
              {feedback.length === 0 && <Empty>No feedback yet.</Empty>}
            </ul>
          </OfficeCard>
          <OfficeCard
            title="Fitness tests"
            description="Record a result; the chart shows progress over time"
          >
            <form
              className="mb-3 flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const v = Number(value);
                if (!value.trim() || !Number.isFinite(v) || v < 0) return;
                void run(
                  () =>
                    mustReceipt(
                      db
                        .from("fitness_results")
                        .insert({
                          organisation_id: organisationId,
                          player_id: playerId,
                          test: testId,
                          value: v,
                        })
                        .select("id")
                        .single(),
                    ),
                  "Result saved",
                ).then((saved) => {
                  if (saved) setValue("");
                });
              }}
            >
              <select
                className="scorer-input w-auto"
                value={testId}
                onChange={(e) => setTestId(e.target.value)}
              >
                {fitnessTests.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <input
                className="scorer-input w-28"
                inputMode="decimal"
                placeholder={fitnessTest(testId)?.unit}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
              <button className="action-secondary" disabled={disabled}>
                <Dumbbell className="size-4" /> Save
              </button>
            </form>
            {tests.length === 0 ? (
              <Empty>No fitness results yet.</Empty>
            ) : (
              tests.map((test) => (
                <FitnessChart
                  key={test}
                  test={test}
                  rows={fitness.filter((f) => f.test === test)}
                />
              ))
            )}
          </OfficeCard>
        </div>
      )}
    </div>
  );
}

function FitnessChart({ test, rows }: { test: string; rows: Fitness[] }) {
  const info = fitnessTest(test);
  const progress = fitnessProgress(
    rows.map((r) => ({ recorded_on: r.recorded_on, value: Number(r.value) })),
    test,
  );
  const values = progress.points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const W = 280;
  const H = 70;
  const points = progress.points
    .map(
      (p, i) =>
        `${progress.points.length === 1 ? W / 2 : (i / (progress.points.length - 1)) * W},${H - 8 - ((p.value - min) / span) * (H - 16)}`,
    )
    .join(" ");
  return (
    <figure className="mb-3">
      <figcaption className="flex items-center justify-between text-xs">
        <strong>{info?.name ?? test}</strong>
        <span
          className={
            progress.improved
              ? "text-success"
              : progress.improved === false
                ? "text-destructive"
                : "text-muted-foreground"
          }
        >
          Latest {values.at(-1)} {info?.unit}
          {progress.change !== null ? ` (${progress.change > 0 ? "+" : ""}${progress.change})` : ""}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-1 h-16 w-full"
        role="img"
        aria-label={`${info?.name ?? test} over time`}
      >
        <polyline
          points={points}
          fill="none"
          stroke="var(--gold)"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        {progress.points.map((p, i) => (
          <circle
            key={i}
            cx={progress.points.length === 1 ? W / 2 : (i / (progress.points.length - 1)) * W}
            cy={H - 8 - ((p.value - min) / span) * (H - 16)}
            r={3.5}
            fill="var(--gold)"
          />
        ))}
      </svg>
    </figure>
  );
}
