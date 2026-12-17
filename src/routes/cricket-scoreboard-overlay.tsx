import { createFileRoute } from "@tanstack/react-router";
import { PublicProductPage } from "@/components/promo/PublicProductPage";
import { productPages, publicPageHead } from "@/lib/public-product-pages";

const page = productPages.scoreboard;

export const Route = createFileRoute("/cricket-scoreboard-overlay")({
  head: () => publicPageHead(page),
  component: () => <PublicProductPage page={page} />,
});
