import { monitoringEndpoint, monitoringEnvelope } from "./monitoring-policy";

interface MonitoringEvent {
  level: "info" | "warning" | "error";
  name: string;
  message: string;
  context?: Record<string, unknown>;
}

let lastSent = 0;

export function reportMonitoringEvent(event: MonitoringEvent): void {
  if (typeof window === "undefined" || !import.meta.env.PROD) return;
  const url = monitoringEndpoint(
    import.meta.env["VITE_MONITORING_ENDPOINT"],
    window.location.origin,
  );
  if (!url) return;
  const now = Date.now();
  if (now - lastSent < 5000) return;
  lastSent = now;
  const body = JSON.stringify(
    monitoringEnvelope(
      event,
      window.location.pathname,
      import.meta.env["VITE_RELEASE_SHA"],
      new Date(now).toISOString(),
    ),
  );
  // No cookies, referrer, raw errors or automatic redirects. Monitoring never interrupts the app.
  void fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
  }).catch(() => undefined);
}
