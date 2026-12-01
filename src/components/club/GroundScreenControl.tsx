import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, MonitorPlay, Play, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { GroundPreview } from "@/components/ground/GroundPreview";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  defaultGroundSettings,
  groundPageIds,
  groundPageLabels,
  type GroundPageId,
  type GroundScreenSettings,
  type ReplayMode,
} from "@/lib/ground-board";
import {
  loadGroundControl,
  loadReplayCandidates,
  requestGroundReplay,
  saveGroundScreen,
  type ReplayCandidate,
} from "@/lib/ground-screen-cloud";

const intervals = [8, 10, 15, 20, 30, 45, 60, 90, 120];
const replayModes: Array<{ id: ReplayMode; label: string; hint: string }> = [
  { id: "off", label: "Off", hint: "No video on the big screen." },
  { id: "manual", label: "When I send one", hint: "Pick a wicket or boundary below to play it." },
  {
    id: "auto",
    label: "Automatic",
    hint: "Each new wicket and boundary plays once its recording has uploaded.",
  },
];

type GroundControlProps = {
  matchId: string;
  slug: string;
  matchTitle: string;
};

/** Re-scope the complete control surface whenever the match or published board changes. */
export function GroundScreenControl(props: GroundControlProps) {
  return <ScopedGroundControl key={JSON.stringify([props.matchId, props.slug])} {...props} />;
}

function ScopedGroundControl({ matchId, slug, matchTitle }: GroundControlProps) {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<GroundScreenSettings>(defaultGroundSettings);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [savedRecord, setSavedRecord] = useState(false);
  const [error, setError] = useState("");
  const [balls, setBalls] = useState<ReplayCandidate[] | null>(null);
  const [loadingBalls, setLoadingBalls] = useState(false);
  const [replayError, setReplayError] = useState("");
  const [notice, setNotice] = useState("");
  const active = useRef(false);
  const scope = useRef(0);
  const ready = useRef(false);
  const writeLock = useRef(false);
  const settingsRequest = useRef(0);
  const replayRequest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++settingsRequest.current;
    const session = scope.current;
    const current = () =>
      active.current && scope.current === session && settingsRequest.current === request;
    ready.current = false;
    setLoaded(false);
    setLoading(true);
    setError("");
    try {
      const row = await loadGroundControl(matchId);
      if (!current()) return;
      setSettings(row ?? defaultGroundSettings);
      setSavedRecord(row !== null);
      ready.current = true;
      setLoaded(true);
    } catch {
      if (current())
        setError("Screen configuration could not be verified. Refresh before editing.");
    } finally {
      if (current()) setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    if (!open) return;
    active.current = true;
    scope.current += 1;
    setNotice("");
    void reload();
    return () => {
      active.current = false;
      ready.current = false;
      scope.current += 1;
      settingsRequest.current += 1;
      replayRequest.current += 1;
    };
  }, [open, reload]);

  const changeOpen = (next: boolean) => {
    if (writeLock.current) return;
    if (!next) {
      ready.current = false;
      active.current = false;
      scope.current += 1;
      settingsRequest.current += 1;
      replayRequest.current += 1;
      setLoaded(false);
      setBalls(null);
      setReplayError("");
      setLoadingBalls(false);
    }
    setOpen(next);
  };

  const refreshBalls = useCallback(async () => {
    if (!active.current || !ready.current) return;
    const request = ++replayRequest.current;
    const session = scope.current;
    const current = () =>
      active.current && scope.current === session && replayRequest.current === request;
    setBalls(null);
    setReplayError("");
    setLoadingBalls(true);
    try {
      const rows = await loadReplayCandidates(matchId);
      if (current()) setBalls(rows);
    } catch {
      if (current()) setReplayError("Replay eligibility could not be verified. Refresh the list.");
    } finally {
      if (current()) setLoadingBalls(false);
    }
  }, [matchId]);

  useEffect(() => {
    replayRequest.current += 1;
    setBalls(null);
    setLoadingBalls(false);
    setReplayError("");
    if (open && loaded && settings.replays !== "off") void refreshBalls();
  }, [open, loaded, settings.replays, refreshBalls]);

  const save = async (next: GroundScreenSettings) => {
    if (!ready.current || writeLock.current) return;
    const session = scope.current;
    const current = () => active.current && scope.current === session;
    writeLock.current = true;
    setSaving(true);
    setNotice("");
    try {
      const confirmed = await saveGroundScreen(matchId, next);
      if (!current()) return;
      setSettings(confirmed);
      setSavedRecord(true);
      setNotice("Saved configuration confirmed.");
    } catch {
      if (current()) {
        toast.error("Screen update could not be confirmed. Checking the recorded configuration.");
        await reload();
      }
    } finally {
      writeLock.current = false;
      if (current()) setSaving(false);
    }
  };

  const togglePage = (id: GroundPageId) => {
    const pages = settings.pages.includes(id)
      ? settings.pages.filter((page) => page !== id)
      : groundPageIds.filter((page) => page === id || settings.pages.includes(page));
    if (pages.length === 0) return;
    void save({ ...settings, pages });
  };

  const sendReplay = async (ball: ReplayCandidate) => {
    if (!ready.current || writeLock.current || settings.replays === "off") return;
    const session = scope.current;
    const current = () => active.current && scope.current === session;
    writeLock.current = true;
    setSaving(true);
    setNotice("");
    try {
      const eligible = await loadReplayCandidates(matchId);
      if (!current()) return;
      setBalls(eligible);
      if (!eligible.some((item) => item.id === ball.id))
        throw new Error("This delivery is no longer in the eligible replay list.");
      const confirmed = await requestGroundReplay(matchId, ball.id);
      if (!current()) return;
      setSettings(confirmed);
      setNotice(
        `Replay request recorded: over ${ball.over_number}.${ball.ball_in_over}. Playback is not confirmed.`,
      );
    } catch (reason) {
      if (current()) {
        setBalls(null);
        setReplayError("Replay request not confirmed. Refresh eligibility before retrying.");
        toast.error(reason instanceof Error ? reason.message : "Replay request not confirmed.");
        await reload();
      }
    } finally {
      writeLock.current = false;
      if (current()) setSaving(false);
    }
  };

  const disabled = saving || loading || !loaded;
  const screenLink = `/ground/${slug}`;

  return (
    <>
      <button
        type="button"
        className="action-secondary"
        onClick={() => changeOpen(true)}
        title="Choose what the big screen at the ground shows"
      >
        Screen control <MonitorPlay className="size-3.5" />
      </button>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent className="ground-control max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Ground screen · {matchTitle}</DialogTitle>
            <DialogDescription>
              Open the screen link on the laptop or smart TV connected to the big screen, then press
              Full screen. Recorded settings are confirmed here; playback depends on each screen.
            </DialogDescription>
          </DialogHeader>

          <div className="ground-control-preview" aria-label="Live preview of the big screen">
            {open && loaded && (
              <GroundPreview
                key={JSON.stringify([slug, settings.showNames])}
                slug={slug}
                settings={settings}
              />
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={screenLink} target="_blank" rel="noreferrer" className="action-primary">
              Open screen <ExternalLink className="size-3.5" />
            </a>
            <button
              type="button"
              className="action-secondary"
              onClick={() => {
                const link = `${window.location.origin}${screenLink}`;
                void navigator.clipboard
                  .writeText(link)
                  .then(() => toast.success("Screen link copied"))
                  .catch(() => window.prompt("Copy the screen link", link));
              }}
            >
              Copy link
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2" role="status">
            <p className="office-meta">
              {loading
                ? "Checking saved screen settings…"
                : loaded
                  ? savedRecord
                    ? "Recorded configuration loaded"
                    : "No saved configuration visible. Changes require confirmation."
                  : "Screen configuration unavailable"}
            </p>
            <button
              type="button"
              className="action-secondary min-h-11"
              disabled={loading || saving}
              onClick={() => void reload()}
            >
              <RefreshCw className="size-4" /> Refresh settings
            </button>
          </div>
          {error && (
            <p className="office-meta" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="office-meta" role="status">
              {notice}
            </p>
          )}
          <section className="ground-control-section">
            <h3>Pages</h3>
            <div className="insights-toggle" role="group" aria-label="Page switching">
              {(["auto", "manual"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={settings.mode === mode}
                  className={settings.mode === mode ? "is-active" : ""}
                  disabled={disabled}
                  onClick={() => void save({ ...settings, mode })}
                >
                  {mode === "auto" ? "Change automatically" : "I choose the page"}
                </button>
              ))}
            </div>
            {settings.mode === "auto" ? (
              <>
                <p className="ground-control-hint">
                  Tick the pages to rotate through. Pages with nothing to show yet are skipped.
                </p>
                <div className="ground-control-pages">
                  {groundPageIds.map((id) => (
                    <label key={id} className={settings.pages.includes(id) ? "is-on" : ""}>
                      <input
                        type="checkbox"
                        checked={settings.pages.includes(id)}
                        onChange={() => togglePage(id)}
                        disabled={disabled}
                      />
                      {groundPageLabels[id]}
                    </label>
                  ))}
                </div>
                <label className="ground-control-row">
                  Seconds per page
                  <select
                    value={settings.intervalSeconds}
                    onChange={(event) =>
                      void save({ ...settings, intervalSeconds: Number(event.target.value) })
                    }
                    disabled={disabled}
                  >
                    {[...new Set([...intervals, settings.intervalSeconds])]
                      .sort((a, b) => a - b)
                      .map((value) => (
                        <option key={value} value={value}>
                          {value} seconds
                        </option>
                      ))}
                  </select>
                </label>
              </>
            ) : (
              <>
                <p className="ground-control-hint">
                  Tap a page to put it on the big screen now. It stays until you pick another.
                </p>
                <div className="ground-control-pages">
                  {groundPageIds.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={settings.manualPage === id ? "is-on" : ""}
                      aria-pressed={settings.manualPage === id}
                      onClick={() => void save({ ...settings, manualPage: id })}
                      disabled={disabled}
                    >
                      {groundPageLabels[id]}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>

          <section className="ground-control-section">
            <h3>Player names</h3>
            <label className="ground-control-row">
              <span>
                Show names on the batting and bowling pages
                <small>
                  Adults are named. Junior players are named only when a parent-signed publicity
                  consent is recorded and current; everyone else shows as their batting position or
                  bowling order.
                </small>
              </span>
              <input
                type="checkbox"
                checked={settings.showNames}
                onChange={(event) => void save({ ...settings, showNames: event.target.checked })}
                disabled={disabled}
              />
            </label>
          </section>

          <section className="ground-control-section">
            <h3>Video replays</h3>
            <div className="insights-toggle" role="group" aria-label="Replays">
              {replayModes.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={settings.replays === mode.id}
                  className={settings.replays === mode.id ? "is-active" : ""}
                  disabled={disabled}
                  onClick={() => void save({ ...settings, replays: mode.id })}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <p className="ground-control-hint">
              {replayModes.find((mode) => mode.id === settings.replays)?.hint} Replays play only on
              a screen signed in with a club account, use the angles your phones or club cameras
              filmed, and only for balls where the batter and bowler have public-highlight consent.
              A replay also needs a completed, available recording. Requesting it does not prove
              that playback has started.
            </p>
            {loaded && settings.replays !== "off" && (
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm">Recent wickets and boundaries</strong>
                  <button
                    type="button"
                    className="app-chip-button"
                    onClick={() => void refreshBalls()}
                    disabled={loadingBalls || disabled}
                  >
                    <RefreshCw className="size-4" /> Refresh
                  </button>
                </div>
                {replayError ? (
                  <p className="ground-control-hint" role="alert">
                    {replayError}
                  </p>
                ) : !balls ? (
                  <p className="ground-control-hint">
                    {loadingBalls
                      ? "Checking eligible deliveries…"
                      : "Replay eligibility has not been loaded."}
                  </p>
                ) : balls.length === 0 ? (
                  <p className="ground-control-hint">
                    No wickets or boundaries with public-highlight consent yet.
                  </p>
                ) : (
                  <ul className="ground-control-balls">
                    {balls.slice(0, 12).map((ball) => (
                      <li key={ball.id}>
                        <span>
                          Over {ball.over_number}.{ball.ball_in_over} ·{" "}
                          {ball.wicket ? "Wicket" : ball.batter_runs === 6 ? "Six" : "Four"}
                        </span>
                        <button
                          type="button"
                          className="app-chip-button"
                          disabled={disabled || loadingBalls}
                          onClick={() => void sendReplay(ball)}
                        >
                          <Play className="size-4" /> Request replay
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        </DialogContent>
      </Dialog>
    </>
  );
}
