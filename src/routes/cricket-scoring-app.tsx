import { createFileRoute } from "@tanstack/react-router";
import { PublicProductPage } from "@/components/promo/PublicProductPage";
import { productPages, publicPageHead } from "@/lib/public-product-pages";

const page = productPages.scoring;

export const Route = createFileRoute("/cricket-scoring-app")({
  head: () => publicPageHead(page),
  component: () => <PublicProductPage page={page} />,
});
