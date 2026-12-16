import { useEffect, useRef, useState } from "react";
import { CheckCheck, Megaphone, Send, Trash2 } from "lucide-react";
import { getCloudClient } from "@/lib/cloud";
import { can, type PlatformRole } from "@/lib/platform";
import type { PlatformDashboardData } from "@/lib/platform-cloud";
import { Empty } from "@/components/office/ui";
import { when } from "@/lib/office-format";
import { createLivePolling } from "@/lib/live-polling";
import { collectDashboardPages } from "@/lib/dashboard-load";
import {
  messageChannelMatches,
  teamMessageLimit,
  unreadMessageIds,
  visibleMessageReads,
} from "@/lib/team-chat-scope";

interface Message {
  id: string;
  team_id: string | null;
  author_id: string;
  author_name: string;
  body: string;
  is_announcement: boolean;
  created_at: string;
}
interface Read {
  message_id: string;
  user_id: string;
  reader_name: string;
  read_at: string;
}
type ChatProps = { organisationId: string; role: PlatformRole; club: PlatformDashboardData };
type ChatSnapshot = { messages: Message[]; reads: Read[]; me: string; loadedAt: string };

export function TeamChat(props: ChatProps) {
  return <ScopedTeamChat key={`${props.organisationId}:${props.role}`} {...props} />;
}

function ScopedTeamChat({ organisationId, role, club }: ChatProps) {
  const [channel, setChannel] = useState("club");
  const channels = [
    { id: "club", name: "Whole club" },
    ...club.teams
      .filter((team) => !team.external)
      .map((team) => ({ id: team.id, name: team.name })),
  ];
  const selected = channels.find((item) => item.id === channel) ?? channels[0]!;
  return (
    <section className="space-y-4">
      <div>
        <p className="panel-kicker">Messages</p>
        <h2 className="text-2xl font-bold tracking-tight">Team chat &amp; announcements</h2>
        <p className="office-meta">
          Channels organise club communications by team. They are visible to authorised club
          members, not private conversations. Read acknowledgements are visible to the sender and
          managers.
        </p>
      </div>
      <label className="grid gap-1 text-xs sm:max-w-xs">
        Message channel
        <select
          className="scorer-input min-h-11 w-full"
          value={selected.id}
          onChange={(event) => setChannel(event.target.value)}
        >
          {channels.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <ChannelChat
        key={selected.id}
        organisationId={organisationId}
        role={role}
        club={club}
        channel={selected.id}
        channelName={selected.name}
      />
    </section>
  );
}

function ChannelChat({
  organisationId,
  role,
  club,
  channel,
  channelName,
}: ChatProps & { channel: string; channelName: string }) {
  const [snapshot, setSnapshot] = useState<ChatSnapshot | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [body, setBody] = useState("");
  const [announce, setAnnounce] = useState(false);
  const [openReads, setOpenReads] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const manager = can(role, "events.manage");
  const end = useRef<HTMLDivElement>(null);
  const scope = useRef<{
    active: boolean;
    writing: boolean;
    generation: number;
    poller: ReturnType<typeof createLivePolling>;
  } | null>(null);

  useEffect(() => {
    const poller = createLivePolling({
      load: async () => {
        if (!current.active || current.writing) return;
        const generation = ++current.generation;
        const valid = () => current.active && generation === current.generation;
        setRefreshing(true);
        try {
          if (!navigator.onLine) throw new Error("Offline");
          const db = getCloudClient();
          const { data: auth, error: authError } = await db.auth.getUser();
          if (authError || !auth.user) throw new Error("Account unavailable");
          const me = auth.user.id;
          let query = db
            .from("team_messages")
            .select("id,team_id,author_id,author_name,body,is_announcement,created_at")
            .eq("organisation_id", organisationId);
          query = channel === "club" ? query.is("team_id", null) : query.eq("team_id", channel);
          const result = await query
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(teamMessageLimit);
          if (result.error || !Array.isArray(result.data)) throw new Error("Messages unavailable");
          const messages = [...(result.data as Message[])].reverse();
          if (messages.some((message) => !messageChannelMatches(message, channel)))
            throw new Error("Wrong channel");
          const ids = messages.map((message) => message.id);
          const reads = ids.length
            ? await collectDashboardPages<Read>(async (from, to) => {
                const response = await db
                  .from("team_message_reads")
                  .select("message_id,user_id,reader_name,read_at")
                  .in("message_id", ids)
                  .order("message_id")
                  .order("user_id")
                  .range(from, to);
                if (response.error || !Array.isArray(response.data))
                  throw new Error("Receipts unavailable");
                return response.data as Read[];
              })
            : [];
          const latest = await db.auth.getUser();
          if (latest.error || latest.data.user?.id !== me) throw new Error("Account changed");
          if (!valid()) return;
          setSnapshot({
            messages,
            reads: visibleMessageReads(reads, ids),
            me,
            loadedAt: new Date().toLocaleTimeString(),
          });
          setError("");
        } catch {
          if (valid()) {
            setSnapshot(null);
            setError("Messages could not be verified. Refresh this channel before posting.");
          }
        } finally {
          if (valid()) setRefreshing(false);
        }
      },
      interval: () => (document.hidden ? 60_000 : 20_000),
      schedule: (callback, delay) => window.setTimeout(callback, delay),
      cancel: (timer) => window.clearTimeout(timer),
    });
    const current = { active: true, writing: false, generation: 0, poller };
    scope.current = current;
    const refresh = () => void poller.request();
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    const offline = () => {
      current.generation += 1;
      setSnapshot(null);
      setRefreshing(false);
      setError("Offline. Reconnect to load this channel.");
    };
    refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    return () => {
      current.active = false;
      current.generation += 1;
      poller.dispose();
      scope.current = null;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
    };
  }, [organisationId, channel]);

  const messages = snapshot?.messages ?? [];
  const reads = snapshot?.reads ?? [];
  const me = snapshot?.me ?? "";
  const myName = club.members.find((member) => member.userId === me)?.displayName ?? "Club member";
  const unread = unreadMessageIds(messages, reads, me);

  const write = async (action: () => Promise<void>, success: string, onSuccess?: () => void) => {
    const current = scope.current;
    if (!current?.active || current.writing || !snapshot || refreshing) return;
    current.writing = true;
    const generation = ++current.generation;
    const valid = () => current.active && generation === current.generation;
    setBusy(true);
    setNotice("");
    try {
      const { data: auth, error: authError } = await getCloudClient().auth.getUser();
      if (authError || auth.user?.id !== snapshot.me || !valid())
        throw new Error("Account changed");
      await action();
      if (valid()) {
        setNotice(success);
        onSuccess?.();
      }
    } catch {
      if (valid()) {
        setSnapshot(null);
        setNotice(
          "The change could not be confirmed. Check the refreshed channel before retrying.",
        );
      }
    } finally {
      current.writing = false;
      if (current.active) {
        setBusy(false);
        void current.poller.request();
      }
    }
  };
  const send = () => {
    const text = body.trim();
    if (!text || text.length > 2000) return;
    void write(
      async () => {
        const { error: sendError } = await getCloudClient()
          .from("team_messages")
          .insert({
            organisation_id: organisationId,
            team_id: channel === "club" ? null : channel,
            author_name: myName,
            body: text,
            is_announcement: announce && manager,
          })
          .select("id")
          .single();
        if (sendError) throw sendError;
      },
      "Message recorded.",
      () => {
        setBody("");
        setAnnounce(false);
      },
    );
  };
  const remove = (message: Message) => {
    if (!(manager || message.author_id === me)) return;
    if (!window.confirm("Remove this message from the club channel?")) return;
    void write(async () => {
      let query = getCloudClient()
        .from("team_messages")
        .delete()
        .eq("id", message.id)
        .eq("organisation_id", organisationId);
      query = channel === "club" ? query.is("team_id", null) : query.eq("team_id", channel);
      const result = await query.select("id").single();
      if (result.error) throw result.error;
    }, "Message removed.");
  };
  const markRead = () => {
    if (!unread.length) return;
    void write(async () => {
      const result = await getCloudClient()
        .from("team_message_reads")
        .upsert(
          unread.map((id) => ({ message_id: id, user_id: me, reader_name: myName })),
          { onConflict: "message_id,user_id", ignoreDuplicates: true },
        );
      if (result.error) throw result.error;
    }, "Loaded messages acknowledged.");
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">{channelName}</h3>
          <p className="office-meta" role="status">
            {refreshing
              ? "Checking messages…"
              : snapshot
                ? "Last loaded " + snapshot.loadedAt
                : "Not verified"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="action-secondary min-h-11"
            disabled={busy || refreshing}
            onClick={() => void scope.current?.poller.request()}
          >
            Refresh
          </button>
          <button
            type="button"
            className="action-secondary min-h-11"
            disabled={!snapshot || busy || refreshing || unread.length === 0}
            onClick={markRead}
          >
            Mark loaded messages read ({unread.length})
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="office-card text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      {messages
        .filter((message) => message.is_announcement)
        .slice(-3)
        .map((message) => (
          <div key={"pin-" + message.id} className="office-card flex gap-3">
            <Megaphone className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden="true" />
            <div className="min-w-0">
              <p className="whitespace-pre-wrap break-words text-sm font-semibold">
                {message.body}
              </p>
              <p className="office-meta">
                {message.author_name} · {when(message.created_at)}
              </p>
            </div>
          </div>
        ))}
      <div
        className="office-card max-h-[60vh] space-y-2 overflow-y-auto"
        aria-label="Loaded messages"
      >
        {snapshot && messages.length === 0 && <Empty>No messages yet. Say hello.</Empty>}
        {messages.map((message) => {
          const mine = message.author_id === me;
          const readers = reads.filter(
            (row) => row.message_id === message.id && row.user_id !== message.author_id,
          );
          return (
            <div key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`min-w-0 max-w-[90%] rounded-2xl border px-3 py-2 ${mine ? "border-gold/40 bg-gold/10" : "border-border bg-card"}`}
              >
                {!mine && <p className="text-xs font-bold text-gold">{message.author_name}</p>}
                <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>
                <div className="mt-1 flex flex-wrap items-center justify-end gap-2 text-xs text-muted-foreground">
                  <span>{when(message.created_at)}</span>
                  {(mine || manager) && (
                    <>
                      <button
                        type="button"
                        className="app-chip-button min-h-11"
                        onClick={() => setOpenReads(openReads === message.id ? null : message.id)}
                        aria-expanded={openReads === message.id}
                      >
                        <CheckCheck className="size-3" /> Read by {readers.length}
                      </button>
                      <button
                        type="button"
                        className="app-icon-button min-h-11 min-w-11"
                        disabled={busy || refreshing}
                        aria-label="Delete message"
                        onClick={() => remove(message)}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </>
                  )}
                </div>
                {openReads === message.id && (mine || manager) && (
                  <p className="mt-1 break-words text-xs text-muted-foreground">
                    {readers.length
                      ? readers.map((row) => row.reader_name).join(", ")
                      : "No recorded acknowledgements"}
                  </p>
                )}
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="office-meta">
          Latest {teamMessageLimit} messages at most; older records are not displayed here.
        </p>
        <button
          type="button"
          className="action-secondary min-h-11"
          onClick={() => end.current?.scrollIntoView({ block: "end" })}
        >
          Jump to latest
        </button>
      </div>
      <form
        className="office-card space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <label className="grid gap-1 text-xs">
          Write a message to {channelName}
          <textarea
            className="scorer-input min-h-24 w-full"
            maxLength={2000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            disabled={busy}
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="office-meta">{body.length}/2000 characters</span>
          {manager && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={announce}
                disabled={busy}
                onChange={(event) => setAnnounce(event.target.checked)}
              />{" "}
              Announcement
            </label>
          )}
          <button
            type="submit"
            className="action-primary min-h-11"
            disabled={!snapshot || busy || refreshing || !body.trim()}
          >
            <Send className="size-4" /> {busy ? "Working…" : "Send"}
          </button>
        </div>
      </form>
    </div>
  );
}
