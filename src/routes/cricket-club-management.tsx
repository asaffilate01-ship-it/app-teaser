import { createFileRoute } from "@tanstack/react-router";
import { PublicProductPage } from "@/components/promo/PublicProductPage";
import { productPages, publicPageHead } from "@/lib/public-product-pages";

const page = productPages.club;

export const Route = createFileRoute("/cricket-club-management")({
  head: () => publicPageHead(page),
  component: () => <PublicProductPage page={page} />,
});
