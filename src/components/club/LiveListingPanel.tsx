import { Link } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { LocationPicker } from "@/components/club/LocationPicker";
import { loadOrganisationPlace, saveOrganisationPlace } from "@/lib/club-network-cloud";
import { emptyPlace, placeLine, type PlaceValue } from "@/lib/geo";

/** Where the club or league plays: country, province, region and town. Used for Live scores, league search and invitations. */
export function LiveListingPanel({ organisationId }: { organisationId: string }) {
  return <ScopedLiveListing key={organisationId} organisationId={organisationId} />;
}

function ScopedLiveListing({ organisationId }: { organisationId: string }) {
  const [place, setPlace] = useState<PlaceValue>(emptyPlace);
  const [verified, setVerified] = useState(false);
  const scope = useRef({ active: false, revision: 0, saving: false });
  const [state, setState] = useState<"loading" | "idle" | "saving" | "saved" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const current = scope.current;
    if (!current.active || current.saving) return;
    const revision = ++current.revision;
    const valid = () => current.active && current.revision === revision;
    setState("loading");
    setVerified(false);
    setError(null);
    try {
      const next = await loadOrganisationPlace(organisationId);
      if (valid()) {
        setPlace(next);
        setVerified(true);
        setState("idle");
      }
    } catch {
      if (valid()) {
        setError("Location could not be verified. Refresh before editing.");
        setState("error");
      }
    }
  }, [organisationId]);

  useEffect(() => {
    const current = scope.current;
    current.active = true;
    const task = window.setTimeout(() => void reload(), 0);
    return () => {
      current.active = false;
      current.revision += 1;
      window.clearTimeout(task);
    };
  }, [reload]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const current = scope.current;
    if (!current.active || current.saving || !verified) return;
    current.saving = true;
    setState("saving");
    setError(null);
    try {
      const next = await saveOrganisationPlace(organisationId, place);
      if (current.active) {
        setPlace(next);
        setState("saved");
      }
    } catch {
      if (current.active) {
        setVerified(false);
        setError("Save could not be confirmed. Refresh before trying again.");
        setState("error");
      }
    } finally {
      current.saving = false;
    }
  };

  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.035] p-5 shadow-2xl shadow-black/10">
      <div className="mb-4 flex items-start gap-3">
        <MapPin className="mt-0.5 size-5 shrink-0 text-amber-300" aria-hidden="true" />
        <div>
          <h2 className="text-lg font-bold">Where you play</h2>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            Leagues and other clubs find you by this, and your public matches appear under it on{" "}
            <Link
              to="/live"
              className="font-bold text-amber-300 underline-offset-2 hover:underline"
            >
              Live scores
            </Link>
            .
          </p>
        </div>
      </div>
      <form onSubmit={(event) => void save(event)} className="space-y-3">
        <LocationPicker
          value={place}
          disabled={!verified || state === "loading" || state === "saving"}
          onChange={(next) => {
            setPlace(next);
            setState("idle");
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground" role="status">
            {verified ? placeLine(place) || "Not set yet" : "Location not verified"}
          </p>
          <button
            type="submit"
            className="action-primary min-h-11"
            disabled={!verified || state === "loading" || state === "saving"}
          >
            {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : "Save"}
          </button>
        </div>
      </form>
      <button
        type="button"
        className="action-secondary mt-3 min-h-11"
        disabled={state === "loading" || state === "saving"}
        onClick={() => void reload()}
      >
        Refresh location
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}
    </section>
  );
}
