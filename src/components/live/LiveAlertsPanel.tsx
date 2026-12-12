import { Bell, BellRing, CircleDot, CloudRain, Flag, Sparkles, Trophy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  readNotificationPermission,
  requestNotificationPermission,
  useNotificationPermission,
} from "@/hooks/use-notification-permission";
import { browserAlertStatus } from "@/lib/live-notification";
import { liveAlertKinds, type LiveAlertKind, type LiveAlertPrefs } from "@/lib/live-centre";
import type { FeedEvent } from "@/hooks/use-live-centre";

const kindIcon: Record<LiveAlertKind, typeof Bell> = {
  wicket: CircleDot,
  six: Sparkles,
  four: Sparkles,
  milestone: Flag,
  stoppage: CloudRain,
  innings: Flag,
  result: Trophy,
  start: BellRing,
};

export function LiveAlertsPanel({
  prefs,
  setPrefs,
  feed,
  onOpen,
  followingCount,
}: {
  prefs: LiveAlertPrefs;
  setPrefs: (update: (current: LiveAlertPrefs) => LiveAlertPrefs) => void;
  feed: FeedEvent[];
  onOpen: (slug: string) => void;
  followingCount: number;
}) {
  const permission = useNotificationPermission();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const scope = useRef({ active: false, locked: false, request: 0 });
  useEffect(() => {
    const current = scope.current;
    current.active = true;
    return () => {
      current.active = false;
      current.locked = false;
      current.request += 1;
    };
  }, []);
  const browser = browserAlertStatus(permission, prefs.browser);

  const toggleBrowser = async () => {
    const current = scope.current;
    if (!current.active || current.locked) return;
    setMessage("");
    if (prefs.browser) {
      setPrefs((latest) => ({ ...latest, browser: false }));
      return;
    }
    const before = readNotificationPermission();
    if (before !== "default" && before !== "granted") {
      setMessage("Browser permission is unavailable. Check your browser settings.");
      return;
    }
    current.locked = true;
    const request = ++current.request;
    setBusy(true);
    const active = () => current.active && current.request === request;
    try {
      const result = await requestNotificationPermission();
      if (!active()) return;
      if (result === "granted") {
        setPrefs((latest) => ({ ...latest, browser: true }));
      } else {
        setMessage("Notifications were not enabled. Check your browser permissions and retry.");
      }
    } catch {
      if (active()) setMessage("The permission request failed. No alert setting was enabled.");
    } finally {
      if (active()) {
        current.locked = false;
        setBusy(false);
      }
    }
  };

  return (
    <div className="space-y-4">
      <section className="broadcast-panel" aria-labelledby="alert-settings">
        <h2 id="alert-settings" className="flex items-center gap-2 text-base font-bold">
          <Bell className="size-4 text-gold" aria-hidden="true" /> Match alerts
        </h2>
        <p className="mt-1 text-xs scoreboard-muted">Pick what pops up while this page is open.</p>
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Alert types">
          {liveAlertKinds.map((kind) => (
            <button
              key={kind.id}
              type="button"
              className="live-toggle"
              aria-pressed={prefs.kinds[kind.id]}
              onClick={() =>
                setPrefs((latest) => ({
                  ...latest,
                  kinds: { ...latest.kinds, [kind.id]: !latest.kinds[kind.id] },
                }))
              }
            >
              {kind.label}
            </button>
          ))}
        </div>
        <div className="live-segment mt-3" role="radiogroup" aria-label="Which matches">
          <button
            type="button"
            role="radio"
            aria-checked={prefs.scope === "all"}
            onClick={() => setPrefs((latest) => ({ ...latest, scope: "all" }))}
          >
            All matches
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={prefs.scope === "following"}
            onClick={() => setPrefs((latest) => ({ ...latest, scope: "following" }))}
          >
            Followed ({followingCount})
          </button>
        </div>
        <label className="rule-toggle mt-3">
          <input
            type="checkbox"
            checked={prefs.browser}
            disabled={busy || !browser.canChange}
            onChange={() => void toggleBrowser()}
          />
          <span>
            <span className="rule-toggle-title">Notify me in another tab</span>
            <span className="rule-toggle-hint">{browser.hint}</span>
          </span>
        </label>
        {busy && (
          <p role="status" className="mt-2 text-xs scoreboard-muted">
            Checking browser permission…
          </p>
        )}
        {message && (
          <p role="status" className="mt-2 text-xs text-amber-700 dark:text-amber-200">
            {message}
          </p>
        )}
        <p className="mt-3 text-[11px] leading-4 scoreboard-muted">
          Want alerts on your phone with the page closed? Open a match and tap “Phone alerts”.
        </p>
      </section>

      <section className="broadcast-panel" aria-labelledby="latest-moments">
        <h2 id="latest-moments" className="panel-kicker">
          Latest moments
        </h2>
        {feed.length === 0 ? (
          <p className="mt-2 text-sm scoreboard-muted">
            Wickets, boundaries, rain delays and results appear here as they happen.
          </p>
        ) : (
          <ol className="mt-2 space-y-1" aria-live="polite">
            {feed.map((event) => {
              const Icon = kindIcon[event.kind];
              return (
                <li key={event.key}>
                  <button
                    type="button"
                    className="live-feed-item"
                    data-kind={event.kind}
                    onClick={() => onOpen(event.slug)}
                  >
                    <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 text-left">
                      <span className="block text-sm font-bold">{event.title}</span>
                      <span className="block truncate text-xs scoreboard-muted">{event.body}</span>
                    </span>
                    <time
                      className="shrink-0 text-[10px] scoreboard-muted"
                      dateTime={new Date(event.at).toISOString()}
                    >
                      {new Date(event.at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
