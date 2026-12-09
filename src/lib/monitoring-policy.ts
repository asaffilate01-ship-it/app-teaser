/** Privacy-minimised monitoring envelope: no raw error message, URL, slug, user agent or context. */
const routeGroups = [
  "app",
  "platform",
  "demo",
  "camera",
  "director",
  "scoreboard",
  "overlay",
  "ground",
  "live",
  "club",
  "umpire",
  "check",
] as const;

export function monitoringRouteGroup(pathname: string): string {
  const first = pathname.split("/")[1] ?? "";
  if (pathname === "/") return "home";
  return (routeGroups as readonly string[]).includes(first) ? first : "other";
}

export function monitoringEndpoint(value: unknown, origin: string): URL | null {
  if (typeof value !== "string" || !value.trim() || value.length > 512) return null;
  try {
    const endpoint = new URL(value.trim(), origin);
    if (
      endpoint.protocol !== "https:" ||
      endpoint.username ||
      endpoint.password ||
      endpoint.search ||
      endpoint.hash ||
      endpoint.pathname === "/" ||
      value.trim().startsWith("//") ||
      value.includes("\\")
    )
      return null;
    return endpoint;
  } catch {
    return null;
  }
}

/** Operator-approved exact HTTPS origin, not a wildcard or an arbitrary path. */
export function monitoringOrigin(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value && !url.hostname.includes("*")
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

export function extendMonitoringConnectPolicy(policy: string, origin: unknown): string {
  const source = monitoringOrigin(origin);
  if (!source) return policy;
  return policy
    .split("; ")
    .map((directive) =>
      directive.startsWith("connect-src ") ? directive + " " + source : directive,
    )
    .join("; ");
}

const errorTypes = new Set(["Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError"]);

export function monitoringEnvelope(
  input: { level: "info" | "warning" | "error"; name: string },
  pathname: string,
  release: unknown,
  occurredAt: string,
) {
  return {
    version: 1,
    level: input.level,
    name: errorTypes.has(input.name) ? input.name : "ApplicationEvent",
    routeGroup: monitoringRouteGroup(pathname),
    release:
      typeof release === "string" && /^(?:development|[a-f0-9]{7,40})$/i.test(release)
        ? release
        : "unknown",
    occurredAt,
  };
}
