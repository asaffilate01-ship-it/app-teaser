/** Match editor hosts, not ordinary published Lovable or club domains. */
export function lovablePreviewHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  const label = host.split(".")[0] ?? "";
  const previewSuffix = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"].some((suffix) =>
    host.endsWith(suffix),
  );
  if (
    previewSuffix &&
    (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label) || /^project--.+-dev$/.test(label))
  )
    return true;
  return ["lovableproject.com", "lovableproject-dev.com", "beta.lovable.dev"].some(
    (domain) => host === domain || host.endsWith(`.${domain}`),
  );
}

/** Whether this page may use the app's service worker (offline page + match alerts).
 * Never in development, inside the editor preview frame, or on preview hosts. */
export function serviceWorkerAllowed(input: {
  prod: boolean;
  hostname: string;
  inIframe: boolean;
  search: string;
}): boolean {
  return (
    input.prod &&
    !input.inIframe &&
    new URLSearchParams(input.search).get("sw") !== "off" &&
    !lovablePreviewHost(input.hostname)
  );
}

export function browserServiceWorkerAllowed(): boolean {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return false;
  let inIframe = true;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }
  return serviceWorkerAllowed({
    prod: import.meta.env.PROD,
    hostname: window.location.hostname,
    inIframe,
    search: window.location.search,
  });
}

/** Public pages do not install the offline bundle; existing installations remain active. */
export function appServiceWorkerAction(
  allowed: boolean,
  pathname: string,
): "register" | "unregister" | "none" {
  if (!allowed) return "unregister";
  return /^\/(app|platform|demo)(\/|$)/.test(pathname) ? "register" : "none";
}

/** Match only our worker, including one that has not activated yet. */
export function isCricLumeWorkerScript(scriptURL: string, origin: string): boolean {
  try {
    const url = new URL(scriptURL, origin);
    return url.origin === origin && url.pathname === "/sw.js";
  } catch {
    return false;
  }
}
