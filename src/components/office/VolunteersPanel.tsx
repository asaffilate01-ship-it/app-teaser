import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useMatchdayClock } from "@/hooks/use-matchday-clock";
import { collectVerifiedDashboardPages } from "@/lib/dashboard-load";
import {
  filterVolunteerRoster,
  validVolunteerJob,
  volunteerRoster,
  type VolunteerJob,
  type VolunteerSignup,
  type VolunteerFilter,
} from "@/lib/volunteer-roster";
import { HandHeart, Plus, X } from "lucide-react";
import { can } from "@/lib/platform";
import { getCloudClient } from "@/lib/cloud";
import { Empty, OfficeCard, OfficeField, Pill, type OfficeProps } from "./ui";
import { fromLocal, nameOfMember, when } from "@/lib/office-format";

type Job = VolunteerJob;
type Signup = VolunteerSignup;

export function VolunteersPanel(props: OfficeProps) {
  return <ScopedVolunteers key={`${props.organisationId}:${props.role}`} {...props} />;
}

function ScopedVolunteers({ organisationId, role, club, act }: OfficeProps) {
  const manager = can(role, "events.manage");
  const [snapshot, setSnapshot] = useState<{ jobs: Job[]; signups: Signup[]; me: string } | null>(
    null,
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<VolunteerFilter>("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(12);
  const [loadedAt, setLoadedAt] = useState("");
  const now = useMatchdayClock();
  const scope = useRef({ active: false, revision: 0, writing: false });

  const load = useCallback(async () => {
    const current = scope.current;
    if (!current.active) return;
    const revision = ++current.revision;
    const valid = () => current.active && current.revision === revision;
    setLoading(true);
    try {
      const client = getCloudClient();
      const auth = await client.auth.getUser();
      if (auth.error || !auth.data.user) throw new Error("Account unavailable.");
      const me = auth.data.user.id;
      const [jobs, signups] = await Promise.all([
        collectVerifiedDashboardPages<Job>((from, to) =>
          client
            .from("club_volunteer_jobs")
            .select("id,title,starts_at,places,notes,cancelled_at", { count: "exact" })
            .eq("organisation_id", organisationId)
            .order("starts_at")
            .order("id")
            .range(from, to),
        ),
        collectVerifiedDashboardPages<Signup>((from, to) =>
          client
            .from("club_volunteer_signups")
            .select("id,job_id,user_id", { count: "exact" })
            .eq("organisation_id", organisationId)
            .order("id")
            .range(from, to),
        ),
      ]);
      const latest = await client.auth.getUser();
      const jobIds = new Set(jobs.map((job) => job.id));
      if (
        latest.error ||
        latest.data.user?.id !== me ||
        signups.some((row) => !jobIds.has(row.job_id))
      )
        throw new Error("Roster scope changed.");
      if (valid()) {
        setSnapshot({ jobs, signups, me });
        setLoadedAt(new Date().toLocaleTimeString());
        setError("");
      }
    } catch {
      if (valid()) {
        setSnapshot(null);
        setLoadedAt("");
        setError("The volunteer roster could not be verified. Refresh before making changes.");
      }
    } finally {
      if (valid()) setLoading(false);
    }
  }, [organisationId]);

  useEffect(() => {
    const current = scope.current;
    current.active = true;
    const task = window.setTimeout(() => void load(), 0);
    return () => {
      current.active = false;
      current.revision += 1;
      window.clearTimeout(task);
    };
  }, [load]);

  const run = async (action: () => Promise<void>, done: string): Promise<boolean> => {
    const current = scope.current;
    if (!current.active || current.writing || loading || !snapshot) return false;
    current.writing = true;
    setBusy(true);
    try {
      return await act(async () => {
        const auth = await getCloudClient().auth.getUser();
        if (!current.active || auth.error || auth.data.user?.id !== snapshot.me)
          throw new Error("Account changed. Reload the roster.");
        await action();
      }, done);
    } finally {
      if (current.active) {
        await load();
        setBusy(false);
      }
      current.writing = false;
    }
  };
  const must = async (
    request: PromiseLike<{ error: { message: string } | null; data: unknown }>,
  ) => {
    const result = await request;
    if (result.error || !result.data)
      throw new Error(result.error?.message ?? "Change not confirmed.");
  };
  const join = async (jobId: string) => {
    if (!snapshot) throw new Error("Roster unavailable.");
    const client = getCloudClient();
    const result = await client.rpc("volunteer_sign_up", { p_job_id: jobId });
    if (result.error) throw result.error;
    await must(
      client
        .from("club_volunteer_signups")
        .select("id")
        .eq("organisation_id", organisationId)
        .eq("job_id", jobId)
        .eq("user_id", snapshot.me)
        .single(),
    );
  };

  const roster =
    snapshot && now !== null
      ? volunteerRoster(snapshot.jobs, snapshot.signups, snapshot.me, now)
      : [];
  const shown = filterVolunteerRoster(roster, filter, search);
  const disabled = busy || loading || !snapshot || now === null;
  const me = snapshot?.me ?? "";
  return (
    <div className="space-y-4">
      <OfficeCard
        title="Volunteer roster"
        description="Find jobs, see remaining places and review your sign-ups."
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="office-meta" role="status">
            {loading ? "Checking roster…" : loadedAt ? "Last loaded " + loadedAt : "Not verified"}
          </p>
          <button
            type="button"
            className="action-secondary min-h-11"
            disabled={busy || loading}
            onClick={() => void load()}
          >
            Refresh roster
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(["all", "needed", "mine", "full"] as const).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              className={`min-h-16 rounded-xl border p-3 text-left ${filter === id ? "border-primary bg-primary/10" : "border-border"}`}
              onClick={() => {
                setFilter(id);
                setLimit(12);
              }}
            >
              <span className="block text-xs text-muted-foreground">
                {{ all: "All jobs", needed: "Help needed", mine: "My jobs", full: "Full" }[id]}
              </span>
              <strong className="mt-1 block text-lg tabular-nums">
                {snapshot && now !== null ? filterVolunteerRoster(roster, id, "").length : "—"}
              </strong>
            </button>
          ))}
        </div>
        <OfficeField label="Search volunteer jobs" className="mt-3">
          <input
            type="search"
            className="scorer-input min-h-11 w-full"
            value={search}
            placeholder="Teas, scoring, ground prep"
            onChange={(event) => {
              setSearch(event.target.value);
              setLimit(12);
            }}
          />
        </OfficeField>
      </OfficeCard>
      {manager && snapshot && (
        <NewJob
          disabled={disabled}
          onAdd={(job) =>
            run(
              () =>
                must(
                  getCloudClient()
                    .from("club_volunteer_jobs")
                    .insert({ ...job, organisation_id: organisationId })
                    .select("id")
                    .single(),
                ),
              "Job posted — members can now sign up",
            )
          }
        />
      )}
      {snapshot && now !== null && shown.length === 0 && (
        <Empty>
          {roster.length ? "No jobs match your filters." : "No volunteer jobs coming up."}
          {manager ? " Post one above — teas, scoring, bar, ground prep." : ""}
        </Empty>
      )}
      {shown.slice(0, limit).map(({ job, names, mine, remaining }) => {
        const full = remaining === 0;
        return (
          <OfficeCard
            key={job.id}
            title={job.title}
            description={when(job.starts_at)}
            action={
              <Pill tone={full ? "good" : "warn"}>
                {names.length}/{job.places} filled · {remaining} left
              </Pill>
            }
          >
            {job.notes && <p className="office-meta mb-3">{job.notes}</p>}
            {names.length > 0 && (
              <ul className="mb-3 flex flex-wrap gap-1.5">
                {names.map((item) => (
                  <li key={item.id} className="office-pill">
                    {item.user_id === me ? "You" : nameOfMember(club, item.user_id)}
                    {manager && item.user_id !== me && (
                      <button
                        type="button"
                        aria-label="Remove volunteer"
                        disabled={disabled}
                        className="ml-1 min-h-9 min-w-9"
                        onClick={() =>
                          void run(
                            () =>
                              must(
                                getCloudClient()
                                  .from("club_volunteer_signups")
                                  .delete()
                                  .eq("organisation_id", organisationId)
                                  .eq("id", item.id)
                                  .select("id")
                                  .single(),
                              ),
                            "Removed from the job",
                          )
                        }
                      >
                        <X className="size-3" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              {mine ? (
                <button
                  type="button"
                  className="action-secondary min-h-11"
                  disabled={disabled}
                  onClick={() =>
                    void run(
                      () =>
                        must(
                          getCloudClient()
                            .from("club_volunteer_signups")
                            .delete()
                            .eq("organisation_id", organisationId)
                            .eq("id", mine.id)
                            .select("id")
                            .single(),
                        ),
                      "You're off this job",
                    )
                  }
                >
                  Can't make it now
                </button>
              ) : (
                <button
                  type="button"
                  className="action-primary min-h-11"
                  disabled={disabled || full}
                  onClick={() => void run(() => join(job.id), "Thanks — you're down for it")}
                >
                  <HandHeart className="size-4" /> {full ? "All places taken" : "I'll help"}
                </button>
              )}
              {manager && (
                <button
                  type="button"
                  className="action-secondary min-h-11"
                  disabled={disabled}
                  onClick={() =>
                    void run(
                      () =>
                        must(
                          getCloudClient()
                            .from("club_volunteer_jobs")
                            .update({ cancelled_at: new Date().toISOString() })
                            .eq("organisation_id", organisationId)
                            .eq("id", job.id)
                            .select("id")
                            .single(),
                        ),
                      "Job cancelled",
                    )
                  }
                >
                  Cancel job
                </button>
              )}
            </div>
          </OfficeCard>
        );
      })}
      {shown.length > limit && (
        <button
          type="button"
          className="action-secondary min-h-11 w-full"
          onClick={() => setLimit((value) => value + 12)}
        >
          Show more jobs ({shown.length - limit} remaining)
        </button>
      )}
    </div>
  );
}

function NewJob({
  onAdd,
  disabled,
}: {
  disabled: boolean;
  onAdd: (job: {
    title: string;
    starts_at: string;
    places: number;
    notes: string | null;
  }) => Promise<boolean>;
}) {
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [places, setPlaces] = useState(2);
  const [notes, setNotes] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const start = fromLocal(startsAt);
    const input = {
      title: title.trim(),
      starts_at: start ?? "",
      places,
      notes: notes.trim() || null,
    };
    if (disabled || !validVolunteerJob(input)) return;
    if (await onAdd(input)) {
      setTitle("");
      setNotes("");
    }
  };
  return (
    <OfficeCard
      title="Post a volunteer job"
      description="Members see it here and put their name down. You see who's coming."
    >
      <form
        onSubmit={(event) => void submit(event)}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <OfficeField label="Job" className="lg:col-span-2">
          <input
            required
            minLength={2}
            maxLength={80}
            className="scorer-input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Teas for Saturday's 1st XI"
          />
        </OfficeField>
        <OfficeField label="When">
          <input
            required
            type="datetime-local"
            className="scorer-input"
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
          />
        </OfficeField>
        <OfficeField label="People needed">
          <input
            type="number"
            min={1}
            max={50}
            className="scorer-input"
            value={places}
            onChange={(event) =>
              setPlaces(Math.max(1, Math.min(50, Number(event.target.value) || 1)))
            }
          />
        </OfficeField>
        <OfficeField label="Notes (optional)" className="sm:col-span-2 lg:col-span-3">
          <input
            maxLength={500}
            className="scorer-input"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Bring a cake; urn is in the kitchen"
          />
        </OfficeField>
        <div className="flex items-end">
          <button className="action-primary min-h-11 w-full" disabled={disabled}>
            <Plus className="size-4" /> Post job
          </button>
        </div>
      </form>
    </OfficeCard>
  );
}
