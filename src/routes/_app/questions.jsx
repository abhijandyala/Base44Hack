import { createFileRoute } from "@tanstack/react-router";
import Questions from "@/components/product-proof/pages/Questions";

export const Route = createFileRoute("/_app/questions")({
  head: () => ({ meta: [{ title: "Questions · Product Proof" }] }),
  component: Questions,
});
