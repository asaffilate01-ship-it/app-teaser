import { createFileRoute } from "@tanstack/react-router";
import { ProductPageLinks, PublicPageShell } from "@/components/promo/PublicProductPage";
import { publicPageHead } from "@/lib/public-product-pages";

export const Route = createFileRoute("/features")({
  head: () =>
    publicPageHead({
      path: "/features",
      title: "Cricket scoring, management and coaching features",
      description:
        "Explore CricLume by workflow: score a match, manage a club, run a league, coach players, review video and display scores.",
    }),
  component: FeaturesPage,
});

function FeaturesPage() {
  return (
    <PublicPageShell>
      <section className="space-y-5">
        <h1 className="font-display text-4xl font-bold">Find the cricket tools you need</h1>
        <p className="max-w-2xl text-muted-foreground">
          Choose your role or goal. You can start a free local match or practise in a fictional
          organisation. Live cloud and paid services depend on the setup and permissions of your
          club.
        </p>
        <ProductPageLinks />
        <a className="action-secondary min-h-11" href="/?section=features">
          View the full feature list
        </a>
      </section>
    </PublicPageShell>
  );
}
