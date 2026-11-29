import { useEffect, useState } from "react";
import { useCloudSession } from "@/hooks/use-cloud-session";
import { usePromos } from "@/hooks/use-promos";
import { getCloudClient, listOrganisationMemberships } from "@/lib/cloud";
import { currentScopedValue, scorerPromoOrganisation } from "@/lib/promo-attribution";

/** Ads in the scorer credit the resolved match owner, or an unambiguous club for local scoring. */
export function useAppPromos(cloudMatchId?: string | null) {
  const { session } = useCloudSession();
  const userId = session?.user.id ?? null;
  const matchId = cloudMatchId ?? null;
  const scope = JSON.stringify([userId, matchId]);
  const [resolved, setResolved] = useState<{ scope: string; value: string | null } | null>(null);
  const organisationId = currentScopedValue(resolved, scope);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const resolve = (value: string | null) => {
      if (active) setResolved({ scope, value });
    };
    void (async () => {
      try {
        if (matchId) {
          const { data, error } = await getCloudClient()
            .from("matches")
            .select("owner_organisation_id")
            .eq("id", matchId)
            .maybeSingle();
          const owner = !error ? (data?.owner_organisation_id ?? null) : null;
          resolve(
            scorerPromoOrganisation({
              cloudMatchId: matchId,
              matchOwner: owner,
              membershipIds: [],
            }),
          );
          return;
        }
        const memberships = await listOrganisationMemberships();
        resolve(
          scorerPromoOrganisation({
            cloudMatchId: null,
            matchOwner: null,
            membershipIds: memberships.map((item) => item.organisationId),
          }),
        );
      } catch {
        resolve(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId, matchId, scope]);

  return usePromos({
    surface: "app",
    enabled: !userId || resolved?.scope === scope,
    member: userId ? { organisationId, userId } : null,
  });
}
