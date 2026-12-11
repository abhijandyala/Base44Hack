import { createFileRoute } from "@tanstack/react-router";
import PublicAnswer from "@/components/product-proof/pages/PublicAnswer";

// Public, signed-out answer page: no app chrome and no fixture controls.
export const Route = createFileRoute("/a/$slug")({
  ssr: false,
  head: () => ({ meta: [{ title: "Product Proof answer" }] }),
  component: PublicAnswer,
});
