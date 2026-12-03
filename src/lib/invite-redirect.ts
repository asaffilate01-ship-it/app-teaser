const canonicalOrigin = "https://criclume.com";
const fallback = `${canonicalOrigin}/platform`;
const authPath =
  /^\/(?:platform|app|sponsor-desk|umpire|check(?:\/[\w-]+)?|(?:camera|director)\/[\w-]+)\/?$/;

/** Email links use the public brand domain, never a preview or arbitrary host. */
export function brandedEmailRedirect(destination: string): string {
  try {
    const url = new URL(destination);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password)
      return fallback;
    if (!authPath.test(url.pathname)) return fallback;
    const origin = url.hostname === "localhost" ? url.origin : canonicalOrigin;
    return `${origin}${url.pathname}`;
  } catch {
    return fallback;
  }
}

/** Club invitations always open the platform, with no external redirect parameters. */
export function safeInviteRedirect(origin: string): string {
  try {
    return brandedEmailRedirect(new URL("/platform", origin).href);
  } catch {
    return fallback;
  }
}
