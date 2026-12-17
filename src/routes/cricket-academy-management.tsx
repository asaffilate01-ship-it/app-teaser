import { createFileRoute } from "@tanstack/react-router";
import { PublicProductPage } from "@/components/promo/PublicProductPage";
import { productPages, publicPageHead } from "@/lib/public-product-pages";

const page = productPages.academy;

export const Route = createFileRoute("/cricket-academy-management")({
  head: () => publicPageHead(page),
  component: () => <PublicProductPage page={page} />,
});
