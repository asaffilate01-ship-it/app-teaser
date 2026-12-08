/** Build a fresh public route, never forwarding query strings or private match identifiers. */
export function publicScoreboardShareUrl(origin: string, slug: string): string | null {
  if (
    !slug ||
    slug.length > 200 ||
    slug.trim() !== slug ||
    slug === "." ||
    slug === ".." ||
    ["/", "\\", "?", "#"].some((character) => slug.includes(character)) ||
    Array.from(slug).some(
      (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    )
  )
    return null;
  try {
    const host = new URL(origin);
    if (host.protocol !== "https:" || host.origin !== origin) return null;
    return new URL("/scoreboard/" + encodeURIComponent(slug), host).href;
  } catch {
    return null;
  }
}

export function publicScoreboardWhatsAppUrl(url: string): string {
  const share = new URL("https://wa.me/");
  share.searchParams.set("text", "Follow the cricket score on CricLume: " + url);
  return share.href;
}
