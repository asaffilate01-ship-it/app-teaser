import { createFileRoute } from "@tanstack/react-router";
import { PublicProductPage } from "@/components/promo/PublicProductPage";
import { productPages, publicPageHead } from "@/lib/public-product-pages";

const page = productPages.training;

export const Route = createFileRoute("/training-centre")({
  head: () => publicPageHead(page),
  component: () => <PublicProductPage page={page} />,
});
