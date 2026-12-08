import { BarChart3, Download, Gauge, History, Trophy, Video } from "lucide-react";
import { scorerDestinations, type ScorerDestination } from "@/lib/scorer-navigation";

const icons = {
  score: Gauge,
  timeline: History,
  scorecard: Trophy,
  analysis: BarChart3,
  video: Video,
} as const;

export function ScorerMatchNavigation({
  active,
  onChange,
  onExport,
}: {
  active: ScorerDestination;
  onChange: (tab: ScorerDestination) => void;
  onExport: () => void;
}) {
  return (
    <>
      <nav
        aria-label="Match sections"
        className="no-scrollbar sticky top-[var(--criclume-header-height,65px)] z-30 mx-0 hidden gap-1 overflow-x-auto border-b border-border bg-card/95 px-3 py-2 backdrop-blur-xl md:mt-4 md:flex md:rounded-xl md:border md:px-2"
      >
        {scorerDestinations.map(({ id, label }) => {
          const Icon = icons[id];
          return (
            <button
              key={id}
              type="button"
              aria-current={active === id ? "page" : undefined}
              onClick={() => onChange(id)}
              className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring lg:px-4 ${
                active === id
                  ? "bg-primary/10 font-bold text-foreground ring-1 ring-inset ring-primary/40"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onExport}
          aria-label="Export match backup"
          className="ml-auto flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Download className="size-4" aria-hidden="true" />
          <span className="hidden lg:inline">Export match</span>
        </button>
      </nav>

      {active !== "score" && (
        <div className="flex justify-end px-4 pt-3 md:hidden">
          <button
            type="button"
            onClick={onExport}
            className="flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted focus-visible:outline-ring"
          >
            <Download className="size-4" aria-hidden="true" /> Export match backup
          </button>
        </div>
      )}

      <nav
        aria-label="Scorer bottom navigation"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card/95 px-2 pt-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto grid w-full max-w-lg grid-cols-5 gap-1">
          {scorerDestinations.map(({ id, label, mobileLabel }) => {
            const Icon = icons[id];
            const selected = active === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={selected ? "page" : undefined}
                aria-label={`${label} section`}
                onClick={() => onChange(id)}
                className={`flex min-h-[62px] min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${
                  selected
                    ? "bg-primary/10 text-foreground"
                    : "text-muted-foreground active:bg-muted"
                }`}
              >
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="max-w-full truncate">{mobileLabel}</span>
                <span
                  className={`h-0.5 w-5 rounded-full ${selected ? "bg-primary" : "bg-transparent"}`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
