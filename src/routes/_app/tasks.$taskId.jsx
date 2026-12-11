import { createFileRoute } from "@tanstack/react-router";
import Tasks from "@/components/product-proof/pages/Tasks";

export const Route = createFileRoute("/_app/tasks/$taskId")({
  head: () => ({ meta: [{ title: "Tasks · Product Proof" }] }),
  component: Tasks,
});
