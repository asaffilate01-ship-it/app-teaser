import { useCallback, useEffect, useRef, useState } from "react";
import { useMatchdayClock } from "@/hooks/use-matchday-clock";
import { toast } from "sonner";
import { LoaderCircle } from "lucide-react";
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

export function UmpiresPanel({ organisationId, role, club }: OfficeProps) {
  const [data, setData] = useState<UmpirePanelData | null>(null);
  const now = useMatchdayClock();
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const reload = useCallback(async () => {
    const id = ++request.current;
    try {
      const next = await loadUmpirePanel(organisationId);
      if (id === request.current) {
        setData(next);
        setError(null);
      }
    } catch (reason) {
      if (id === request.current) {
        setData(null);
        setError(reason instanceof Error ? reason.message : "The umpire panel could not load.");
      }
    }
  }, [organisationId]);
  useEffect(() => {
    void reload();
    return () => {
      request.current += 1;
    };
  }, [reload]);
  const act = useCallback<Act>(
    async (action, done) => {
      try {
        await action();
        if (done) toast.success(done);
        await reload();
        return true;
      } catch (reason) {
        toast.error(reason instanceof Error ? friendlyUmpire(reason.message) : "That didn't work.");
        await reload();
        return false;
      }
    },
    [reload],
  );

  if (error && !data)
    return (
      <div className="office-card">
        <p className="office-meta">{error}</p>
        <button type="button" className="action-secondary mt-3" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    );
  if (!data || now === null)
    return (
      <div className="office-card flex items-center gap-2 text-sm">
        <LoaderCircle className="size-4 animate-spin" /> Loading umpires…
      </div>
    );

  return (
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
  );
}
