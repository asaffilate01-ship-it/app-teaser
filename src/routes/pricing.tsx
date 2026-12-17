import { useVisitorRegion } from "@/hooks/use-visitor-region";
import { createFileRoute } from "@tanstack/react-router";
import { PublicPageShell } from "@/components/promo/PublicProductPage";
import { publicPageHead } from "@/lib/public-product-pages";
import { defaultRegion, findRegion, regions } from "@/lib/pricing";
import { planOrder, planFeatures, teamLimit } from "@/lib/plans";
import { en } from "@/lib/content";

export const Route = createFileRoute("/pricing")({
  head: () =>
    publicPageHead({
      path: "/pricing",
      title: "Cricket scoring, club and league pricing",
      description:
        "Compare CricLume Starter, Club and League plans, regional team pricing and optional video add-ons.",
    }),
  component: PricingPage,
});

function PricingPage() {
  const { region, setRegion, hydrated } = useVisitorRegion();
  return (
    <PublicPageShell>
      <section className="space-y-5">
        <h1 className="font-display text-4xl font-bold">CricLume pricing</h1>
        <p className="max-w-2xl text-muted-foreground">
          {en.pricing.pilotNotice} {region.note}
        </p>
        <label className="block max-w-sm space-y-2">
          <span className="font-semibold">Select your country</span>
          <select
            className="scorer-input min-h-11"
            value={region.code}
            disabled={!hydrated}
            onChange={(event) => setRegion(findRegion(event.target.value) ?? defaultRegion)}
          >
            {regions.map((item) => (
              <option key={item.code} value={item.code}>
                {item.country} ({item.currency})
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-4 md:grid-cols-3">
          {planOrder.map((plan, index) => {
            const copy = en.pricing.plans[index]!;
            const price =
              plan === "starter"
                ? en.pricing.free
                : plan === "club"
                  ? region.clubPrice
                  : (region.leaguePrice ?? en.pricing.custom);
            const period =
              plan === "club"
                ? region.period
                : plan === "league"
                  ? (region.leaguePeriod ?? copy.period)
                  : copy.period;
            const limit = teamLimit(plan);
            return (
              <article key={plan} className="surface-card flex flex-col gap-4 p-5">
                <h2 className="font-display text-2xl font-bold">{copy.name}</h2>
                <p className="text-3xl font-bold">
                  {price}
                  <span className="ml-2 text-sm font-normal text-muted-foreground">{period}</span>
                </p>
                <p className="text-sm">{copy.blurb}</p>
                <p className="text-sm text-muted-foreground">
                  {limit === 1
                    ? "One team"
                    : plan === "club"
                      ? "No fixed team-count cap; billing is per team."
                      : "No fixed team-count cap."}
                </p>
                <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
                  <li>Basic scoring included</li>
                  <li>
                    Scoring analytics:{" "}
                    {planFeatures[plan].scoringAnalytics === "included"
                      ? "included"
                      : "not included"}
                  </li>
                  <li>
                    Video:{" "}
                    {planFeatures[plan].video === "addon" ? "separate paid add-on" : "not included"}
                  </li>
                  <li>
                    Own domain:{" "}
                    {planFeatures[plan].customDomain === "included"
                      ? "included for eligible clubs"
                      : "not included"}
                  </li>
                </ul>
                {plan === "league" && region.leagueNote && (
                  <p className="text-sm text-muted-foreground">{region.leagueNote}</p>
                )}
                {plan === "starter" ? (
                  <a href="/app" className="action-primary mt-auto min-h-11">
                    Start free
                  </a>
                ) : (
                  <a href="/demo" className="action-secondary mt-auto min-h-11">
                    Explore in practice
                  </a>
                )}
              </article>
            );
          })}
        </div>
        <section className="surface-card space-y-2 p-5">
          <h2 className="text-xl font-bold">Video add-on</h2>
          <p>
            {region.addonPrice ?? en.pricing.addon.price} ·{" "}
            {region.addonPeriod ?? en.pricing.addon.period}
          </p>
          <p className="text-sm text-muted-foreground">
            Provider setup and private recording acceptance are required. No live payment is taken
            from this page.
          </p>
        </section>
        <a href="/?section=pricing" className="action-secondary min-h-11">
          Full regional plan comparison
        </a>
      </section>
    </PublicPageShell>
  );
}
