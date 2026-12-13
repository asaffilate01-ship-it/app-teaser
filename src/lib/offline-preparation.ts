export type OfflinePreparationEvidence = {
  workerControlled: boolean;
  shellCached: boolean;
  storageReadable: boolean;
  coordinatedWrites: boolean;
  persistence: boolean | null;
};

export function offlinePreparationChecks(evidence: OfflinePreparationEvidence) {
  return [
    {
      label: "App service worker",
      available: evidence.workerControlled,
      detail: evidence.workerControlled
        ? "CricLume's offline worker controls this page."
        : "Open the scorer online and allow its offline worker to finish installing.",
    },
    {
      label: "Cached scorer shell",
      available: evidence.shellCached,
      detail: evidence.shellCached
        ? "A marked, isolated scorer shell was found; the current build still needs an offline pilot."
        : "No cached scorer page was found. Do not rely on offline restart.",
    },
    {
      label: "Device storage access",
      available: evidence.storageReadable,
      detail: evidence.storageReadable
        ? "Local storage can be read. This does not confirm a successful new save."
        : "Device storage could not be read. Keep a private match backup.",
    },
    {
      label: "Coordinated device saves",
      available: evidence.coordinatedWrites,
      detail: evidence.coordinatedWrites
        ? "The browser provides the Web Locks API used by CricLume."
        : "Use a supported secure browser before relying on device saves.",
    },
    {
      label: "Storage persistence",
      available: evidence.persistence === true,
      detail:
        evidence.persistence === true
          ? "Browser reports persistent storage. Backups are still required."
          : "Persistence is not confirmed. Browser storage may be reclaimed.",
    },
  ];
}

/** A visible, successful HTML cache entry is evidence of a shell, not of a usable match. */
export function isScorerShellResponse(input: {
  ok: boolean;
  url: string;
  contentType: string | null;
  origin: string;
  marker: string | null;
  redirected: boolean;
}): boolean {
  try {
    const url = new URL(input.url);
    return (
      input.ok &&
      url.origin === input.origin &&
      url.pathname === "/offline-shell/app" &&
      input.marker === "app-v1" &&
      !input.redirected &&
      Boolean(input.contentType?.toLowerCase().includes("text/html"))
    );
  } catch {
    return false;
  }
}
