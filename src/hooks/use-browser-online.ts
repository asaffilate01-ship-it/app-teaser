import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function snapshot(): boolean | null {
  return navigator.onLine;
}

/** Browser network hint only, never proof of a successful backend request. */
export function useBrowserOnline(): boolean | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}
