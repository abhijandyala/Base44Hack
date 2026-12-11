import { createFileRoute } from "@tanstack/react-router";
import GroupReview from "@/components/product-proof/pages/GroupReview";

export const Route = createFileRoute("/_app/groups/$groupId")({
  head: () => ({ meta: [{ title: "Group review · Product Proof" }] }),
  component: GroupReview,
});
