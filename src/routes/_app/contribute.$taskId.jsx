import { createFileRoute } from "@tanstack/react-router";
import ContributorTask from "@/components/product-proof/pages/ContributorTask";

export const Route = createFileRoute("/_app/contribute/$taskId")({
  head: () => ({ meta: [{ title: "Your filming task · Product Proof" }] }),
  component: ContributorTask,
});
