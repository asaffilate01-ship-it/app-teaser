/** Only exact, operator-configured secure origins may extend camera page CSP. */
export function cameraConnectOrigins(value: unknown): string[] {
  if (typeof value !== "string" || !value.trim() || value.length > 2048) return [];
  const entries = value.split(",").map((entry) => entry.trim());
  if (entries.length > 12) return [];
  const origins = new Set<string>();
  for (const entry of entries) {
    try {
      const url = new URL(entry);
      if (
        !["https:", "wss:"].includes(url.protocol) ||
        url.origin !== entry ||
        url.username ||
        url.password ||
        url.hostname.includes("*") ||
        !/^[a-z0-9.-]+$/i.test(url.hostname)
      )
        return [];
      origins.add(url.origin);
    } catch {
      return [];
    }
  }
  return [...origins];
}

export function cameraPageConnectSources(pathname: string, value: unknown): string[] {
  return /^\/(camera|director)\/[^/]+\/?$/.test(pathname) ? cameraConnectOrigins(value) : [];
}

/** LiveKit credentials must not be sent to an insecure or ambiguous URL. */
export function isCameraProviderUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 512) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "wss:" &&
      cameraConnectOrigins(url.origin).length === 1 &&
      (value === url.origin || value === url.origin + "/")
    );
  } catch {
    return false;
  }
}

export function extendCameraConnectPolicy(
  policy: string,
  pathname: string,
  value: unknown,
): string {
  const sources = cameraPageConnectSources(pathname, value);
  if (!sources.length) return policy;
  return policy
    .split("; ")
    .map((directive) =>
      directive.startsWith("connect-src ") ? directive + " " + sources.join(" ") : directive,
    )
    .join("; ");
}
