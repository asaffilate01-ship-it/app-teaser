export type BrowserAlertPermission = "default" | "denied" | "granted" | "unsupported";
type NotificationSource = {
  readonly permission: NotificationPermission;
  requestPermission: () => Promise<NotificationPermission>;
};

/** Stored intent is never proof that this browser can deliver a notification. */
export function browserAlertStatus(permission: BrowserAlertPermission | null, wanted: boolean) {
  if (permission === null)
    return { canChange: wanted, hint: "Checking browser notification support." };
  if (permission === "unsupported")
    return {
      canChange: wanted,
      hint: "This browser does not support system notifications. In-page alerts remain available.",
    };
  if (permission === "denied")
    return {
      canChange: wanted,
      hint: wanted
        ? "Your saved choice is paused by browser permission. Turn it off here or change browser settings."
        : "Notifications are blocked in your browser settings.",
    };
  if (permission === "default" && wanted)
    return {
      canChange: true,
      hint: "Your saved choice is not active. Turn it off and on to request permission again.",
    };
  return {
    canChange: true,
    hint: "Shows a system notification when this page is open in the background.",
  };
}

export function currentNotificationPermission(
  source: NotificationSource | null,
): BrowserAlertPermission {
  if (!source) return "unsupported";
  const value = source.permission;
  return value === "granted" || value === "denied" || value === "default" ? value : "unsupported";
}

/** Must be called from an explicit user action. Confirm current permission after the prompt. */
export async function requestBrowserAlertPermission(
  source: NotificationSource | null,
): Promise<BrowserAlertPermission> {
  const before = currentNotificationPermission(source);
  if (!source || before !== "default") return before;
  const result = await source.requestPermission();
  const actual = currentNotificationPermission(source);
  return result === "granted" && actual === "granted"
    ? "granted"
    : actual === "granted"
      ? "default"
      : actual;
}
