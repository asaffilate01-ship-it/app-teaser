import { useHydrated } from "@tanstack/react-router";

/** Dates show in UTC while the page is drawn on the server, then switch to the visitor's own time and language. */
export function dateLabel(iso: string | null, withTime = true, local = true): string {
  if (!iso) return "Date to be confirmed";
  const date = new Date(iso);
  return date.toLocaleString(local ? undefined : "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : { year: "numeric" }),
    ...(local ? {} : { timeZone: "UTC" }),
  });
}

export function useDateLabel() {
  const local = useHydrated();
  return (iso: string | null, withTime = true) => dateLabel(iso, withTime, local);
}
