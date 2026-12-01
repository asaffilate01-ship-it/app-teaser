import { useEffect, useMemo, useState } from "react";
import {
  availablePages,
  buildGroundBoard,
  groundPageLabels,
  pageOnScreen,
  type GroundScreenSettings,
  type PublicBoardInput,
} from "@/lib/ground-board";
import { fetchGroundNames, fetchPublicBoard } from "@/lib/ground-screen-cloud";
import { GroundPage } from "@/components/ground/GroundPages";
import { createLivePolling } from "@/lib/live-polling";

/**
 * Small live copy of the big screen inside the control panel. It is drawn here rather than framed,
 * because the site refuses to load inside frames (protection against click-jacking).
 */
export function GroundPreview({
  slug,
  settings,
}: {
  slug: string;
  settings: GroundScreenSettings;
}) {
  const [board, setBoard] = useState<PublicBoardInput | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    let revision = 0;
    const clear = () => {
      revision += 1;
      setBoard(null);
      setNames({});
    };
    clear();
    const polling = createLivePolling({
      load: async () => {
        if (!navigator.onLine || document.visibilityState !== "visible") return;
        const request = revision;
        try {
          const next = await fetchPublicBoard(slug);
          if (!active || revision !== request) return;
          if (!next) {
            clear();
            return;
          }
          const allowed = settings.showNames ? await fetchGroundNames(slug) : {};
          if (!active || revision !== request || !navigator.onLine) return;
          setBoard(next);
          setNames(allowed);
        } catch {
          if (active && revision === request) clear();
        }
      },
      interval: () => 5_000,
      schedule: (callback, delay) => window.setTimeout(callback, delay),
      cancel: (timer) => window.clearTimeout(timer),
    });
    const refresh = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) {
        clear();
        return;
      }
      void polling.request();
    };
    refresh();
    const clock = window.setInterval(() => setNow(Date.now()), 1_000);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", clear);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      polling.dispose();
      window.clearInterval(clock);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", clear);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [slug, settings.showNames]);

  const view = useMemo(
    () => (board ? buildGroundBoard(board, settings.showNames ? names : {}) : null),
    [board, names, settings.showNames],
  );
  if (!board || !view) {
    return (
      <div className="stay-dark gs-stage gs-stage-preview gs-waiting">
        <p>Waiting for the live score…</p>
      </div>
    );
  }
  const page = pageOnScreen(settings, availablePages(view), now).page;
  return (
    <div className="stay-dark gs-stage gs-stage-preview">
      <header className="gs-head">
        <div className="gs-head-teams">
          <strong>{view.homeTeam}</strong>
          <span>v</span>
          <strong>{view.awayTeam}</strong>
        </div>
        <p className="gs-head-title">{groundPageLabels[page]}</p>
        <div className="gs-head-status" />
      </header>
      <section className="gs-body">
        <GroundPage
          page={page}
          board={view}
          state={(board.liveState ?? {}) as Record<string, unknown>}
        />
      </section>
      <footer className="gs-foot">
        <span className="gs-brand">Preview</span>
      </footer>
    </div>
  );
}
