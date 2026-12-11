import { createFileRoute, redirect } from "@tanstack/react-router";

// The retailer path starts at Questions. Shoppers land on /a/$slug, contributors on /contribute/$taskId.
export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/questions" });
  },
});
