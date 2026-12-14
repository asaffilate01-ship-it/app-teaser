import { useEffect, useState } from "react";
import { listEvidence, type EvidenceFile } from "@/lib/analysis-cloud";
import { getCloudClient, isCloudConfigured } from "@/lib/cloud";
import {
  defaultEvidenceFilters,
  evidenceLibraryPageKey,
  evidenceLibraryScopeKey,
  type EvidenceFilters,
} from "@/lib/evidence-library";
const field = "rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-sm text-white";
type EvidenceLibraryProps = {
  organisationId: string;
  matchId: string;
  version: number;
  busy: boolean;
  onOpen: (file: EvidenceFile) => void;
  onSelect: (file: EvidenceFile) => void;
  onRemove: (file: EvidenceFile) => void;
};

export function EvidenceLibrary(props: EvidenceLibraryProps) {
  return (
    <ScopedEvidenceLibrary
      key={evidenceLibraryScopeKey(props.organisationId, props.matchId)}
      {...props}
    />
  );
}

function ScopedEvidenceLibrary({ version, ...props }: EvidenceLibraryProps) {
  const [draft, setDraft] = useState<EvidenceFilters>({ ...defaultEvidenceFilters });
  const [filters, setFilters] = useState<EvidenceFilters>({ ...defaultEvidenceFilters });
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);
  return (
    <div className="mt-5 space-y-4">
      <form
        aria-label="Evidence library filters"
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          setFilters({ ...draft });
          setPage(0);
          setRetry((value) => value + 1);
        }}
      >
        <label className="grid gap-1 text-sm">
          Search filenames
          <input
            className={field}
            maxLength={150}
            value={draft.search}
            onChange={(e) => setDraft((f) => ({ ...f, search: e.target.value }))}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Media type
          <select
            aria-label="Media type"
            className={field}
            value={draft.kind}
            onChange={(e) =>
              setDraft((f) => ({ ...f, kind: e.target.value as EvidenceFilters["kind"] }))
            }
          >
            <option value="all">Photos and videos</option>
            <option value="image">Photos only</option>
            <option value="video">Videos only</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Recorded age category
          <select
            aria-label="Recorded age category"
            className={field}
            value={draft.people}
            onChange={(e) =>
              setDraft((f) => ({ ...f, people: e.target.value as EvidenceFilters["people"] }))
            }
          >
            <option value="all">All age categories</option>
            <option value="adult">Marked adult-only</option>
            <option value="junior">Juniors or uncertain</option>
          </select>
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <button type="submit" className={field}>
            Search evidence
          </button>
          <button
            type="button"
            className={field}
            onClick={() => {
              setDraft({ ...defaultEvidenceFilters });
              setFilters({ ...defaultEvidenceFilters });
              setPage(0);
              setRetry((value) => value + 1);
            }}
          >
            Reset library filters
          </button>
        </div>
      </form>
      <p className="text-xs text-slate-400">
        Search covers unexpired evidence for this match. Age categories are recorded by the
        uploader; they are not AI estimates or permission for external analysis.
      </p>
      <EvidenceLibraryPage
        key={evidenceLibraryPageKey(filters, page, version, retry)}
        {...props}
        filters={filters}
        page={page}
        onRetry={() => setRetry((value) => value + 1)}
        onPrevious={() => setPage((value) => value - 1)}
        onNext={() => setPage((value) => value + 1)}
      />
    </div>
  );
}

type EvidenceLibraryPageProps = Omit<EvidenceLibraryProps, "version"> & {
  filters: EvidenceFilters;
  page: number;
  onRetry: () => void;
  onPrevious: () => void;
  onNext: () => void;
};

function EvidenceLibraryPage({
  organisationId,
  matchId,
  filters,
  page,
  busy,
  onOpen,
  onSelect,
  onRemove,
  onRetry,
  onPrevious,
  onNext,
}: EvidenceLibraryPageProps) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof listEvidence>> | null>(null);
  const [error, setError] = useState("");
  const loading = result === null && !error;

  useEffect(() => {
    let active = true;
    let accountId: string | null = null;
    const subscription = isCloudConfigured()
      ? getCloudClient().auth.onAuthStateChange((event, session) => {
          if (
            event === "SIGNED_OUT" ||
            event === "USER_UPDATED" ||
            (event === "SIGNED_IN" && session?.user.id !== accountId)
          ) {
            active = false;
            setResult(null);
            setError("Account changed. Retry the private evidence library.");
          }
        })
      : null;
    void listEvidence(organisationId, matchId, filters, page)
      .then((value) => {
        if (active) {
          accountId = value.accountId;
          setResult(value);
        }
      })
      .catch(() => {
        if (active)
          setError(
            "Evidence could not be loaded. Check your connection and club access, then try again.",
          );
      });
    return () => {
      active = false;
      subscription?.data.subscription.unsubscribe();
    };
  }, [organisationId, matchId, filters, page]);

  return (
    <div className="space-y-4" aria-busy={loading}>
      {loading && <p role="status">Loading evidence library…</p>}
      {error && (
        <div role="alert" className="text-sm text-amber-200">
          {error}{" "}
          <button className="underline" onClick={onRetry}>
            Retry library
          </button>
        </div>
      )}
      {!loading && result && (
        <>
          {!result.files.length && (
            <p role="status" className="text-sm text-slate-400">
              {result.total === 0
                ? "No matching evidence. Try changing your filters."
                : "This page is now empty. Return to a previous page or reset the filters."}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {result.files.map((f) => (
              <article key={f.id} className="min-w-0 rounded-xl border border-white/10 p-3">
                <button
                  disabled={busy}
                  className="block min-h-11 max-w-full break-words text-left text-emerald-300"
                  title={f.label}
                  onClick={() => onOpen(f)}
                >
                  {f.label}
                </button>
                <p className="mt-2 text-xs text-slate-400">
                  {f.kind === "image" ? "Photo" : "Video"} ·{" "}
                  {f.includes_junior
                    ? "Junior/uncertain — external AI blocked"
                    : "Marked adult-only — provider consent still required"}
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <button
                    disabled={busy}
                    aria-label={`Use ${f.label} in observation`}
                    className="min-h-11 text-sm text-amber-200 underline"
                    onClick={() => onSelect(f)}
                  >
                    Use in observation
                  </button>
                  {f.created_by === result.accountId && (
                    <button
                      disabled={busy}
                      aria-label={`Remove my upload: ${f.label}`}
                      className="min-h-11 text-sm text-slate-300 underline"
                      onClick={() => onRemove(f)}
                    >
                      Remove my upload
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button className={field} disabled={loading || page === 0} onClick={onPrevious}>
          Previous evidence
        </button>
        <span aria-live="polite">
          Evidence page {page + 1}
          {result && !loading
            ? result.files.length
              ? ` · ${result.first}–${result.last} of ${result.total} matching files`
              : ` · ${result.total} matching files at last check`
            : ""}
        </span>
        <button className={field} disabled={loading || !result?.hasMore} onClick={onNext}>
          Next evidence
        </button>
      </div>
    </div>
  );
}
