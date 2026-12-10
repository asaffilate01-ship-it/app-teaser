import { useCallback, useEffect, useRef, useState } from "react";
import { useMatchdayClock } from "@/hooks/use-matchday-clock";
import { toast } from "sonner";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  friendlyUmpire,
  loadUmpirePanel,
  umpireOffice,
  type UmpirePanelData,
} from "@/lib/umpires-cloud";
import { UmpireReportsDesk } from "@/components/umpire/UmpireReports";
import {
  UmpiresWorkspace,
  type UmpireOfficeOperations,
  type UmpireAct as Act,
} from "./UmpiresWorkspace";
import type { OfficeProps } from "./ui";

const operations: UmpireOfficeOperations = {
  ...umpireOffice,
  async updateLogistics(ids, patch) {
    for (const id of ids) await umpireOffice.updateAppointment(id, patch);
  },
};

export function UmpiresPanel(props: OfficeProps) {
  return (
    <ScopedUmpiresPanel key={JSON.stringify([props.organisationId, props.role])} {...props} />
  );
}

function ScopedUmpiresPanel({ organisationId, role, club }: OfficeProps) {
  const [data, setData] = useState<UmpirePanelData | null>(null);
  const now = useMatchdayClock();
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const [saving, setSaving] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const scope = useRef({ active: false, request: 0, ready: false, writing: false });
  const reload = useCallback(async () => {
    const current = scope.current;
    if (!current.active) return false;
    const id = ++current.request;
    const valid = () => current.active && current.request === id;
    current.ready = false;
    setRefreshing(true);
    try {
      const next = await loadUmpirePanel(organisationId);
      if (!valid()) return false;
      setData(next);
      setError(null);
      setCheckedAt(new Date().toISOString());
      current.ready = true;
      return true;
    } catch {
      if (valid()) {
        setData(null);
        setCheckedAt(null);
        setError("Umpire records could not be verified. Refresh before making changes.");
      }
      return false;
    } finally {
      if (valid()) setRefreshing(false);
    }
  }, [organisationId]);
  useEffect(() => {
    const current = scope.current;
    current.active = true;
    const timer = window.setTimeout(() => void reload(), 0);
    const auth = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" || event === "USER_UPDATED") {
        current.request += 1;
        current.ready = false;
        setData(null);
        setCheckedAt(null);
        setError("Account changed. Refresh after signing in.");
        setRefreshing(false);
      }
    });
    return () => {
      window.clearTimeout(timer);
      auth.data.subscription.unsubscribe();
      current.active = false;
      current.ready = false;
      current.request += 1;
    };
  }, [reload]);
  const act = useCallback<Act>(
    async (action, done) => {
      const current = scope.current;
      if (!current.active || !current.ready || current.writing) return false;
      current.writing = true;
      setSaving(true);
      try {
        await action();
        if (!current.active) return false;
        if (done) toast.success(done);
        await reload();
        return current.active;
      } catch (reason) {
        if (current.active) {
          toast.error(reason instanceof Error ? friendlyUmpire(reason.message) : "That didn't work.");
          await reload();
        }
        return false;
      } finally {
        current.writing = false;
        if (current.active) setSaving(false);
      }
    },
    [reload],
  );

  if (error && !data)
    return (
      <div className="office-card">
        <p role="alert" className="office-meta">
          {error}
        </p>
        <button
          type="button"
          className="action-secondary mt-3 min-h-11"
          disabled={refreshing}
          onClick={() => void reload()}
        >
          Try again
        </button>
      </div>
    );
  if (!data || now === null)
    return (
      <div role="status" className="office-card flex items-center gap-2 text-sm">
        <LoaderCircle className="size-4 animate-spin" /> Loading umpires…
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="office-card flex flex-wrap items-center justify-between gap-3">
        <p className="office-meta" role="status">
          {saving
            ? "Saving change…"
            : refreshing
              ? "Checking umpire records…"
              : checkedAt
                ? "Last verified " + new Date(checkedAt).toLocaleTimeString()
                : "Not verified"}
        </p>
        <button
          type="button"
          className="action-secondary min-h-11"
          disabled={saving || refreshing}
          onClick={() => void reload()}
        >
          <RefreshCw className="size-4" aria-hidden="true" /> Refresh records
        </button>
      </div>
      <fieldset disabled={saving || refreshing} className="min-w-0 space-y-4">
        <legend className="sr-only">Umpire administration</legend>
        <UmpiresWorkspace
          organisationId={organisationId}
          role={role}
          club={club}
          data={data}
          act={act}
          operations={operations}
          now={now}
          reports={
            <UmpireReportsDesk
              organisationId={organisationId}
              umpires={data.umpires}
              appointments={data.appointments}
              act={act}
            />
          }
        />
      </fieldset>
    </div>
  );
}
