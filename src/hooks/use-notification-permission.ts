import { useSyncExternalStore } from "react";
import {
  currentNotificationPermission,
  requestBrowserAlertPermission,
  type BrowserAlertPermission,
} from "@/lib/live-notification";

const changeEvent = "criclume:notification-permission";
function notificationSource(): typeof Notification | null {
  return typeof window !== "undefined" && typeof window.Notification === "function"
    ? window.Notification
    : null;
}

export function readNotificationPermission(): BrowserAlertPermission {
  return currentNotificationPermission(notificationSource());
}

function subscribe(onChange: () => void) {
  let active = true;
  let status: PermissionStatus | undefined;
  window.addEventListener("focus", onChange);
  document.addEventListener("visibilitychange", onChange);
  window.addEventListener(changeEvent, onChange);
  // Safari and restricted contexts may reject the Permissions API query.
  try {
    void navigator.permissions
      ?.query({ name: "notifications" })
      .then((result) => {
        if (!active) return;
        status = result;
        status.addEventListener("change", onChange);
        onChange();
      })
      .catch(() => {});
  } catch {
    // Focus and visibility events still refresh the actual browser permission.
  }
  return () => {
    active = false;
    status?.removeEventListener("change", onChange);
    window.removeEventListener("focus", onChange);
    document.removeEventListener("visibilitychange", onChange);
    window.removeEventListener(changeEvent, onChange);
  };
}

export function useNotificationPermission(): BrowserAlertPermission | null {
  return useSyncExternalStore(subscribe, readNotificationPermission, () => null);
}

export async function requestNotificationPermission(): Promise<BrowserAlertPermission> {
  try {
    return await requestBrowserAlertPermission(notificationSource());
  } finally {
    if (typeof window !== "undefined") window.dispatchEvent(new Event(changeEvent));
  }
}
