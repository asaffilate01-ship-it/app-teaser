import { createFileRoute } from "@tanstack/react-router";
import { PublicProductPage } from "@/components/promo/PublicProductPage";
import { productPages, publicPageHead } from "@/lib/public-product-pages";

const page = productPages.league;

export const Route = createFileRoute("/cricket-league-management")({
  head: () => publicPageHead(page),
  component: () => <PublicProductPage page={page} />,
});
