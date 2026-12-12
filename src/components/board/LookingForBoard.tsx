import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, Megaphone, Plus, Search, Trash2 } from "lucide-react";
import { getCloudClient } from "@/lib/cloud";
import { can, type PlatformRole } from "@/lib/platform";
import { countryFlag } from "@/lib/live-centre";
import {
  boardCanClose,
  boardDraftInput,
  boardDraftReceiptMatches,
  boardReceiptMatches,
} from "@/lib/board-safety";
import { Empty, OfficeCard, OfficeField, Pill, day } from "@/components/office/ui";

interface Post {
  id: string;
  organisation_id: string | null;
  kind: string;
  title: string;
  detail: string | null;
  poster_name: string;
  country_code: string | null;
  region: string | null;
  town: string | null;
  play_date: string | null;
  format: string | null;
  contact: string | null;
  status: string;
  created_by: string;
  created_at: string;
}

const kinds = {
  players_wanted: "Players wanted",
  match_wanted: "Match wanted",
  player_available: "Available to play",
} as const;
type Kind = keyof typeof kinds;

/** Clubs looking for players or a fixture, and adult players looking for a game. Signed-in users only. */
export function LookingForBoard({
  organisationId,
  organisationName,
  role,
}: {
  organisationId: string;
  organisationName: string;
  role: PlatformRole;
}) {
  const db = getCloudClient();
  const manager = can(role, "events.manage");
  const [result, setResult] = useState<{
    key: string;
    userId: string | null;
    posts: Post[];
    error: boolean;
  } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const scope = useRef({ active: false, writing: false });
  const pending = useRef<ReturnType<typeof boardDraftInput>>(null);
  const [filter, setFilter] = useState<{ kind: string; country: string; town: string }>({
    kind: "",
    country: "",
    town: "",
  });
  const [form, setForm] = useState({
    kind: "players_wanted" as Kind,
    title: "",
    detail: "",
    country: "",
    region: "",
    town: "",
    date: "",
    format: "",
    contact: "",
  });
  const [open, setOpen] = useState(false);
  const queryKey = JSON.stringify([organisationId, role, filter, refresh]);
  const current = result?.key === queryKey ? result : null;
  const posts = current && !current.error ? current.posts : null;
  const me = current && !current.error ? current.userId : null;

  useEffect(() => {
    const activeScope = scope.current;
    activeScope.active = true;
    return () => {
      activeScope.active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { data: auth, error: authError } = await db.auth.getUser();
        const userId = auth.user?.id;
        if (authError || !userId || !/^[a-f0-9-]{36}$/i.test(userId))
          throw new Error("Account not verified");
        let q = db
          .from("board_posts")
          .select("*")
          .or("kind.neq.player_available,created_by.eq." + userId)
          .eq("status", "open")
          .gt("expires_at", new Date().toISOString());
        if (filter.kind) q = q.eq("kind", filter.kind);
        if (filter.country) q = q.eq("country_code", filter.country.toUpperCase());
        if (filter.town.trim())
          q = q.ilike("town", "%" + filter.town.trim().replace(/[\\%_]/g, "\\$&") + "%");
        const response = await q
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(100);
        if (response.error || !Array.isArray(response.data)) throw new Error("Board unavailable");
        if (active)
          setResult({
            key: queryKey,
            userId,
            posts: (response.data as Post[]).filter(
              (row) => row.kind !== "player_available" || row.created_by === userId,
            ),
            error: false,
          });
      } catch {
        if (active) setResult({ key: queryKey, userId: null, posts: [], error: true });
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [db, filter, queryKey]);

  const runWrite = async (action: (userId: string) => Promise<void>) => {
    const activeScope = scope.current;
    if (!activeScope.active || activeScope.writing || !me) return;
    activeScope.writing = true;
    setBusy(true);
    try {
      const { data, error } = await db.auth.getUser();
      if (error || data.user?.id !== me || !activeScope.active)
        throw new Error("Account not verified");
      await action(me);
    } catch {
      if (activeScope.active)
        toast.error("The change could not be confirmed. Review the board before retrying.");
    } finally {
      activeScope.writing = false;
      if (activeScope.active) {
        setBusy(false);
        setRefresh((value) => value + 1);
      }
    }
  };

  const post = () => {
    if (!manager || !me || scope.current.writing) return;
    const input =
      pending.current ??
      boardDraftInput(form, organisationId, organisationName, me, manager, crypto.randomUUID());
    if (!input) return void toast.error("Check the club post title, country and contact details.");
    if (!window.confirm("Publish this club advert to signed-in users? Do not include junior data."))
      return;
    void runWrite(async (userId) => {
      if (input.created_by !== userId) throw new Error("Account changed");
      pending.current = input;
      setUnconfirmed(true);
      const read = () =>
        db
          .from("board_posts")
          .select("*")
          .eq("id", input.id)
          .maybeSingle();
      const existing = await read();
      if (existing.error) throw existing.error;
      let receipt = existing.data;
      if (!receipt) {
        if (!scope.current.active) return;
        const inserted = await db.from("board_posts").insert(input);
        const verified = await read();
        if (verified.error || !verified.data)
          throw inserted.error ?? verified.error ?? new Error("Post not confirmed");
        receipt = verified.data;
      }
      if (!boardDraftReceiptMatches(receipt, input)) throw new Error("Post not confirmed");
      pending.current = null;
      if (!scope.current.active) return;
      setUnconfirmed(false);
      toast.success("Club post confirmed");
      setOpen(false);
      setForm({ ...form, title: "", detail: "", date: "", contact: "" });
    });
  };

  const closePost = (post: Post) => {
    if (!me || unconfirmed || !boardCanClose(post, organisationId, me, manager)) return;
    if (!window.confirm("Close this post?")) return;
    void runWrite(async (userId) => {
      if (!boardCanClose(post, organisationId, userId, manager)) throw new Error("Wrong scope");
      const { error } = await db
        .from("board_posts")
        .update({ status: "closed" })
        .eq("id", post.id)
        .eq("created_by", post.created_by)
        .eq("kind", post.kind);
      if (error) throw error;
      const receipt = await db
        .from("board_posts")
        .select("id,organisation_id,created_by,kind,status")
        .eq("id", post.id)
        .maybeSingle();
      if (receipt.error || !boardReceiptMatches(receipt.data, post, "closed"))
        throw new Error("Closure not confirmed");
      if (scope.current.active) toast.success("Post closed");
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="panel-kicker">Looking for</p>
          <h2 className="text-2xl font-bold tracking-tight">Find players and fixtures</h2>
          <p className="office-meta">
            Short of players this weekend? Need a friendly? Personal adverts are paused here until
            adult-eligibility checks are enforced by the server.
          </p>
        </div>
        {manager && (
          <button
            type="button"
            className="action-primary min-h-11"
            disabled={busy || !me || unconfirmed}
            onClick={() => setOpen(!open)}
          >
            <Plus className="size-4" /> New club post
          </button>
        )}
      </div>
      {open && manager && (
        <OfficeCard title="New club post">
          <fieldset disabled={busy || unconfirmed} className="grid gap-3 sm:grid-cols-3">
            <OfficeField label="Type">
              <select
                className="scorer-input"
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value as Kind })}
              >
                {(Object.keys(kinds) as Kind[])
                  .filter((k) => k !== "player_available")
                  .map((k) => (
                    <option key={k} value={k}>
                      {kinds[k]}
                      {` (${organisationName})`}
                    </option>
                  ))}
              </select>
            </OfficeField>
            <OfficeField label="Headline" className="sm:col-span-2">
              <input
                className="scorer-input"
                maxLength={120}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder={
                  form.kind === "match_wanted"
                    ? "2nd XI looking for a Sunday friendly"
                    : form.kind === "players_wanted"
                      ? "Need a keeper and a seamer for Saturday"
                      : "All-rounder free most Sundays"
                }
              />
            </OfficeField>
            <OfficeField label="Country code">
              <input
                className="scorer-input"
                maxLength={2}
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value.toUpperCase() })}
                placeholder="GB"
              />
            </OfficeField>
            <OfficeField label="Region">
              <input
                className="scorer-input"
                maxLength={80}
                value={form.region}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
              />
            </OfficeField>
            <OfficeField label="Town">
              <input
                className="scorer-input"
                maxLength={80}
                value={form.town}
                onChange={(e) => setForm({ ...form, town: e.target.value })}
              />
            </OfficeField>
            <OfficeField label="Date">
              <input
                type="date"
                className="scorer-input"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </OfficeField>
            <OfficeField label="Format">
              <input
                className="scorer-input"
                maxLength={40}
                value={form.format}
                onChange={(e) => setForm({ ...form, format: e.target.value })}
                placeholder="T20, 40 overs, tape-ball"
              />
            </OfficeField>
            <OfficeField label="How to get in touch">
              <input
                className="scorer-input"
                maxLength={200}
                value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                placeholder="Email or phone"
              />
            </OfficeField>
            <OfficeField label="Details" className="sm:col-span-3">
              <textarea
                className="scorer-input min-h-16"
                maxLength={1000}
                value={form.detail}
                onChange={(e) => setForm({ ...form, detail: e.target.value })}
              />
            </OfficeField>
          </fieldset>
          <p className="office-meta mt-2">
            Use an authorised club contact, not a junior or personal contact. Signed-in users can
            read this advert. An unconfirmed submission will retry the original draft.
          </p>
          {unconfirmed && (
            <p role="status" className="office-meta mt-2">
              Original draft locked until its submission is reconciled. Retry without editing.
            </p>
          )}
          <button
            type="button"
            className="action-primary mt-3"
            disabled={busy || !me || form.title.trim().length < 3}
            onClick={() => void post()}
          >
            <Megaphone className="size-4" />{" "}
            {busy ? "Checking…" : unconfirmed ? "Retry original post" : "Publish club post"}
          </button>
        </OfficeCard>
      )}
      <div className="office-card grid gap-2 sm:grid-cols-3">
        <select
          className="scorer-input"
          value={filter.kind}
          onChange={(e) => setFilter({ ...filter, kind: e.target.value })}
          aria-label="Type"
        >
          <option value="">Everything</option>
          {(Object.keys(kinds) as Kind[]).map((k) => (
            <option key={k} value={k}>
              {kinds[k]}
            </option>
          ))}
        </select>
        <input
          className="scorer-input"
          maxLength={2}
          placeholder="Country code"
          value={filter.country}
          onChange={(e) => setFilter({ ...filter, country: e.target.value.toUpperCase() })}
          aria-label="Country"
        />
        <label className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            className="scorer-input pl-9"
            placeholder="Town"
            value={filter.town}
            onChange={(e) => setFilter({ ...filter, town: e.target.value })}
            aria-label="Town"
          />
        </label>
      </div>
      {current?.error ? (
        <div role="alert" className="office-card space-y-2">
          <p>Board records could not be verified. Check your account and connection.</p>
          <button
            type="button"
            className="action-secondary min-h-11"
            onClick={() => setRefresh((value) => value + 1)}
          >
            Retry board
          </button>
        </div>
      ) : posts === null ? (
        <p role="status" className="office-meta">
          Loading…
        </p>
      ) : posts.length === 0 ? (
        <Empty>Nothing posted here yet.</Empty>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <p className="office-meta md:col-span-2">Showing up to 100 recent matching posts.</p>
          {posts.map((p) => (
            <OfficeCard
              key={p.id}
              title={p.title}
              description={`${p.poster_name}${p.town ? ` · ${p.town}` : ""}${p.country_code ? ` ${countryFlag(p.country_code)}` : ""}`}
              action={
                <Pill tone={p.kind === "player_available" ? "good" : "warn"}>
                  {kinds[p.kind as Kind] ?? p.kind}
                </Pill>
              }
            >
              {p.detail && <p className="office-meta whitespace-pre-wrap">{p.detail}</p>}
              <p className="mt-2 flex flex-wrap gap-3 text-xs">
                {p.play_date && (
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="size-3.5" /> {day(p.play_date)}
                  </span>
                )}
                {p.format && <span>{p.format}</span>}
                {p.contact && <span className="font-semibold">{p.contact}</span>}
              </p>
              {me && boardCanClose(p, organisationId, me, manager) && (
                <button
                  type="button"
                  className="app-chip-button mt-2 min-h-11"
                  disabled={busy || unconfirmed}
                  onClick={() => closePost(p)}
                >
                  <Trash2 className="size-3.5" /> Close post
                </button>
              )}
            </OfficeCard>
          ))}
        </div>
      )}
    </div>
  );
}
