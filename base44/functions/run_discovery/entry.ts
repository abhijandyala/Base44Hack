import { allowFields, getUser, requireBrandMember } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { callRailway } from "../../shared/railway.ts";
import { integrations } from "../../shared/integrations.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { armNightly, discoveryInput, hasSource, startDiscovery } from "../../shared/v1/discovery.ts";

// A brand admin's "Find questions now" (Phase 9). Railway searches the brand's site,
// reviews and Google in the background and sends what it finds to rw_discovery_results.
// At most once an hour per brand: Railway checks it and says when to try again.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id"]);
  const { brand } = await requireBrandMember(caller, data.brand_id, "admin");
  if (brand.status !== "active") throw new ApiError("invalid_state", "Finish setting up your brand first.", { reason: "brand_not_active" });
  if (integrations().railway().mode !== "connected") {
    throw new ApiError("temporary_failure", "The question finder isn't available right now.", { reason: "railway_not_connected" });
  }
  const db = caller.base44.asServiceRole.entities;
  if (!hasSource(brand) && (await discoveryInput(db, brand, "manual")).products.length === 0) {
    throw new ApiError("invalid_state", "Add your website, connect Shopify or add a product first.", { reason: "nothing_to_search" });
  }
  await rateLimit(caller, { name: "run_discovery", limit: 10, windowSeconds: 3600 });
  const run = await startDiscovery({ db, railway: callRailway, brand, trigger: "manual" });
  await armNightly(callRailway, brand);
  return { run_id: run.run_id, status: run.status };
});
