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
import { useCloudSession } from "@/hooks/use-cloud-session";
import {
  countsTowardShare,
  fillPromoSlots,
  type PromoItem,
  type PromoSlot,
  type PromoSurface,
} from "@/lib/promo-targeting";
import { housePromos } from "@/lib/house-promos";
import {
  createPromoPlayQueue,
  currentScopedValue,
  drainPromoPlayQueue,
  queuePromoPlay,
  promoScopeKey,
  promoViewerIdentityMatches,
} from "@/lib/promo-attribution";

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
  const { session, loading, error } = useCloudSession();
  const observesViewer = signedIn || (surface === "scoreboard" && Boolean(slug));
  const viewerId = observesViewer ? (session?.user.id ?? null) : null;
  const ready =
    !observesViewer ||
    (!loading &&
      !error &&
      (!signedIn || (viewerId !== null && (!member?.userId || member.userId === viewerId))));
  const active = enabled && ready;
  const scope = promoScopeKey({
    surface,
    slug,
    userId: viewerId,
    organisationId,
    signedIn,
    enabled: active,
  });
  const [loaded, setLoaded] = useState<{ scope: string; value: PromoSet } | null>(null);
  const promos = useMemo(
    () =>
      fillPromoSlots(
        (active && currentScopedValue(loaded, scope)) || { top: [], side: [] },
        { top: [], side: [] },
        housePromos,
      ),
    [active, loaded, scope],
  );
  const fetchPublic = useServerFn(getPromos);
  const fetchMember = useServerFn(getMemberPromos);
  const reportPublic = useServerFn(reportPromoPlays);
  const reportMember = useServerFn(reportMemberPromoPlays);
  const reportViewer = useServerFn(reportViewerBoardPlays);
  // Discard unsent plays when the account, organisation or board changes.
  const queue = useMemo(() => createPromoPlayQueue(scope), [scope]);

  useEffect(() => {
    if (!active) return;
    let mounted = true;
    const load = async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      try {
        const next = signedIn
          ? await fetchMember({ data: { organisationId, expectedUserId: viewerId! } })
          : await fetchPublic({ data: slug ? { surface, slug } : { surface } });
        if (mounted) setLoaded({ scope, value: next });
      } catch {
        // No ads is a fine outcome.
      }
    };
    void load();
    // File links last six hours; refresh well before that and pick up new bookings.
    const timer = window.setInterval(() => void load(), 15 * 60_000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [surface, slug, signedIn, organisationId, fetchMember, fetchPublic, active, scope, viewerId]);

  useEffect(() => {
    if (!active) return;
    let mounted = true;
    const flush = async () => {
      const batch = drainPromoPlayQueue(queue, scope);
      if (batch.length === 0) return;
      try {
        if (observesViewer) {
          const current = await currentCloudSession();
          if (!promoViewerIdentityMatches(viewerId, current?.user.id ?? null)) return;
        }
        if (!mounted) return;
        if (signedIn && viewerId) {
          await reportMember({
            data: { organisationId, creativeIds: batch, expectedUserId: viewerId },
          });
        } else if (viewerId && slug && surface === "scoreboard") {
          await reportViewer({ data: { slug, creativeIds: batch, expectedUserId: viewerId } });
        } else if (!signedIn) {
          await reportPublic({
            data: slug ? { surface, slug, creativeIds: batch } : { surface, creativeIds: batch },
          });
        }
      } catch {
        // An unverified or failed batch must not be replayed against another account.
      }
    };
    const timer = window.setInterval(() => void flush(), 30_000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [
    surface,
    slug,
    signedIn,
    viewerId,
    observesViewer,
    organisationId,
    reportMember,
    reportPublic,
    reportViewer,
    active,
    queue,
    scope,
  ]);

  const onPlay = useCallback(
    (creativeId: string) => {
      if (!active) return;
      const item = [...promos.top, ...promos.side].find((entry) => entry.creativeId === creativeId);
      if (!item || !countsTowardShare(item)) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      queuePromoPlay(queue, scope, creativeId);
    },
    [active, promos, queue, scope],
  );

  return { promos, onPlay };
}
