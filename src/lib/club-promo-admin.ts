import type { PromoSlot } from "./promo-targeting.ts";

export const clubPromoMediaKinds: Readonly<Record<string, "image" | "video">> = {
  "image/png": "image",
  "image/jpeg": "image",
  "image/gif": "image",
  "image/webp": "image",
  "video/mp4": "video",
};

export type ClubPromoStatus = "all" | "enabled" | "paused";

export interface ClubPromoDraft {
  sponsor: string;
  slot: PromoSlot;
  seconds: number;
  link: string;
  file: { type: string; size: number } | null;
}

export function clubPromoDraftError(draft: ClubPromoDraft): string | null {
  if (!draft.sponsor.trim() || draft.sponsor.trim().length > 120)
    return "Enter a sponsor name of up to 120 characters.";
  if (!draft.file || !clubPromoMediaKinds[draft.file.type])
    return "Choose a PNG, JPG, GIF, WebP image or MP4 video.";
  if (
    !Number.isSafeInteger(draft.file.size) ||
    draft.file.size <= 0 ||
    draft.file.size > 50 * 1024 * 1024
  )
    return "Choose a non-empty media file of up to 50 MB.";
  if (draft.slot !== "top" && draft.slot !== "side") return "Choose a banner position.";
  if (!Number.isInteger(draft.seconds) || draft.seconds < 3 || draft.seconds > 60)
    return "Enter a duration from 3 to 60 seconds.";
  if (draft.link.trim()) {
    try {
      const url = new URL(draft.link.trim());
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        draft.link.trim().length > 500
      )
        throw new Error("Invalid link");
    } catch {
      return "Use a valid HTTPS link without embedded credentials.";
    }
  }
  return null;
}

export function filterClubPromos<T extends { sponsor: string; slot: PromoSlot; active: boolean }>(
  rows: readonly T[],
  query: string,
  status: ClubPromoStatus,
  slot: "all" | PromoSlot,
): T[] {
  const search = query.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (slot === "all" || row.slot === slot) &&
      (status === "all" || row.active === (status === "enabled")) &&
      (!search || row.sponsor.toLowerCase().includes(search)),
  );
}

/** A missing or mismatched returned row is not confirmation of a write. */
export function confirmedClubPromoWrite(
  result: { id: string; organisation_id: string; active?: boolean } | null,
  organisationId: string,
  expected: { id?: string; active?: boolean } = {},
): boolean {
  return Boolean(
    result &&
    result.id &&
    result.organisation_id === organisationId &&
    (expected.id === undefined || result.id === expected.id) &&
    (expected.active === undefined || result.active === expected.active),
  );
}
