import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  getMemberPromos,
  getPromos,
  reportMemberPromoPlays,
  reportPromoPlays,
  reportViewerBoardPlays,
} from "@/lib/promo.functions";
import { currentCloudSession } from "@/lib/cloud";
import {
  countsTowardShare,
  fillPromoSlots,
  type PromoItem,
  type PromoSlot,
  type PromoSurface,
} from "@/lib/promo-targeting";
import { housePromos } from "@/lib/house-promos";
import { currentScopedValue, promoScopeKey } from "@/lib/promo-attribution";

type PromoSet = Record<PromoSlot, PromoItem[]>;

/**
 * Loads CricLume ad banners for a screen and reports plays in small batches.
 * Signed-in app screens pass `member` so plays can credit the person's club.
 * Order per banner: paid CricLume adverts, then the club's own, then iTechLounge house adverts
 * (also shown offline). Only paid adverts are counted toward a club's revenue share.
 */
export function usePromos(options: {
  surface: PromoSurface;
  slug?: string;
  member?: { organisationId: string | null; userId?: string } | null;
  enabled?: boolean;
}) {
  const { surface, slug, member, enabled = true } = options;
  const signedIn = member != null;
  const organisationId = member?.organisationId ?? null;
  const scope = promoScopeKey({
    surface,
    slug,
    userId: member?.userId,
    organisationId,
    signedIn,
    enabled,
  });
  const [loaded, setLoaded] = useState<{ scope: string; value: PromoSet } | null>(null);
  const promos = useMemo(
    () =>
      fillPromoSlots(
        (enabled && currentScopedValue(loaded, scope)) || { top: [], side: [] },
        { top: [], side: [] },
        housePromos,
      ),
    [enabled, loaded, scope],
  );
  const fetchPublic = useServerFn(getPromos);
  const fetchMember = useServerFn(getMemberPromos);
  const reportPublic = useServerFn(reportPromoPlays);
  const reportMember = useServerFn(reportMemberPromoPlays);
  const reportViewer = useServerFn(reportViewerBoardPlays);
  // On a public scoreboard, a signed-in viewer's plays can count for their own club.
  const [viewerSignedIn, setViewerSignedIn] = useState(false);
  // Each attribution scope has its own pending plays; discard unsent old-scope batches.
  const queue = useMemo(() => ({ ids: [] as string[] }), [scope, viewerSignedIn]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const load = async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      try {
        const next = signedIn
          ? await fetchMember({ data: { organisationId } })
          : await fetchPublic({ data: slug ? { surface, slug } : { surface } });
        if (active) setLoaded({ scope, value: next });
      } catch {
        // No ads is a fine outcome.
      }
    };
    void load();
    // File links last six hours; refresh well before that and pick up new bookings.
    const timer = window.setInterval(() => void load(), 15 * 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [surface, slug, signedIn, organisationId, fetchMember, fetchPublic, enabled, scope]);

  useEffect(() => {
    if (surface !== "scoreboard" || !slug) return;
    let active = true;
    void currentCloudSession()
      .then((session) => {
        if (active) setViewerSignedIn(Boolean(session));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [surface, slug]);

  useEffect(() => {
    if (!enabled) return;
    const flush = () => {
      const batch = [...new Set(queue.ids)].slice(0, 20);
      queue.ids = [];
      if (batch.length === 0) return;
      const sent = signedIn
        ? reportMember({ data: { organisationId, creativeIds: batch } })
        : viewerSignedIn && slug && surface === "scoreboard"
          ? reportViewer({ data: { slug, creativeIds: batch } })
          : reportPublic({
              data: slug ? { surface, slug, creativeIds: batch } : { surface, creativeIds: batch },
            });
      void sent.catch(() => undefined);
    };
    const timer = window.setInterval(flush, 30_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [
    surface,
    slug,
    signedIn,
    viewerSignedIn,
    organisationId,
    reportMember,
    reportPublic,
    reportViewer,
    enabled,
    queue,
  ]);

  const onPlay = useCallback(
    (creativeId: string) => {
      if (!enabled) return;
      const item = [...promos.top, ...promos.side].find((entry) => entry.creativeId === creativeId);
      if (!item || !countsTowardShare(item)) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      queue.ids.push(creativeId);
    },
    [enabled, promos, queue],
  );

  return { promos, onPlay };
}
