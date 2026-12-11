import { createFileRoute } from "@tanstack/react-router";
import AppShell from "@/components/product-proof/AppShell";

// Retailer and contributor screens. Client-rendered: they read the signed-in user and browser storage.
export const Route = createFileRoute("/_app")({
  ssr: false,
  component: AppShell,
});
