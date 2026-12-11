import { createFileRoute } from "@tanstack/react-router";
import Answers from "@/components/product-proof/pages/Answers";

export const Route = createFileRoute("/_app/answers")({
  head: () => ({ meta: [{ title: "Published answers · Product Proof" }] }),
  component: Answers,
});
