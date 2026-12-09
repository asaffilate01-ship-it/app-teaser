import { useState } from "react";
import { isCricLumeWorkerScript } from "@/lib/sw-guard";
import { scorerStorageKey } from "@/lib/scorer-storage";
import {
  offlinePreparationChecks,
  isScorerShellResponse,
  type OfflinePreparationEvidence,
} from "@/lib/offline-preparation";

async function inspectOfflineDevice(): Promise<OfflinePreparationEvidence> {
  let shellCached = false;
  let storageReadable = false;
  let persistence: boolean | null = null;
  try {
    const names = (await caches.keys()).filter((name) => name.startsWith("workbox-precache"));
    for (const name of names) {
      const response = await (await caches.open(name)).match(
        new URL("/app", window.location.origin),
        { ignoreSearch: true },
      );
      if (
        response &&
        isScorerShellResponse({
          ok: response.ok,
          url: response.url,
          contentType: response.headers.get("content-type"),
          origin: window.location.origin,
        })
      ) {
        shellCached = true;
        break;
      }
    }
  } catch {
    // CacheStorage may be unavailable in private browsing or unsupported devices.
  }
  try {
    window.localStorage.getItem(scorerStorageKey);
    storageReadable = true;
  } catch {
    // Never modify or delete scoring storage to test access.
  }
  try {
    persistence = (await navigator.storage?.persisted?.()) ?? null;
  } catch {
    // Persistence is optional and never requested by this check.
  }
  const worker = navigator.serviceWorker?.controller;
  return {
    workerControlled: Boolean(
      worker && isCricLumeWorkerScript(worker.scriptURL, window.location.origin),
    ),
    shellCached,
    storageReadable,
    coordinatedWrites: typeof navigator.locks?.request === "function",
    persistence,
  };
}

export function OfflinePreparation({ deviceSaved }: { deviceSaved: boolean }) {
  const [report, setReport] = useState<ReturnType<typeof offlinePreparationChecks> | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const run = async () => {
    setChecking(true);
    try {
      setReport(offlinePreparationChecks(await inspectOfflineDevice()));
      setCheckedAt(new Date().toLocaleTimeString());
    } finally {
      setChecking(false);
    }
  };
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5" aria-busy={checking}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="panel-kicker">Match-day preparation</p>
          <h2 className="mt-1 text-lg font-bold">Prepare for weak signal</h2>
        </div>
        <button
          type="button"
          disabled={checking}
          onClick={() => void run()}
          className="action-secondary min-h-11"
        >
          {checking ? "Checking…" : "Check offline preparation"}
        </button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Check device capabilities before going to the ground. This does not open or change a match.
      </p>
      <p role="status" className="mt-3 text-xs font-semibold">
        Device save: {deviceSaved ? "Last local save confirmed" : "Not confirmed — keep a backup"}
      </p>
      {checkedAt && <p className="mt-1 text-xs text-muted-foreground">Checked {checkedAt}</p>}
      {report && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {report.map((check) => (
            <div key={check.label} className="min-w-0 rounded-xl border border-border p-3">
              <p className="text-sm font-semibold">{check.label}</p>
              <p className="mt-1 text-xs font-semibold">
                {check.available ? "Available" : "Needs attention"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{check.detail}</p>
            </div>
          ))}
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Open each cloud match while online. Test an offline practice match and reconnect before
        relying on this device. Export private backups; never clear site data to fix a live score.
      </p>
    </section>
  );
}
