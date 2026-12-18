import { getCaller, requireAdmin } from "../../shared/auth.ts";
import { integrations } from "../../shared/integrations.ts";
import { callRailway } from "../../shared/railway.ts";
import { handle } from "../../shared/response.ts";

// Admin-only: which outside keys are filled in this app and on its Railway
// service, and which mode each service runs in (docs/build/key-slots.md).
// Slot names and modes only, never a value.
export default handle(async ({ req }) => {
  const caller = await getCaller(req);
  requireAdmin(caller);
  const base44 = integrations().status();

  let railway = null;
  if (base44.services.railway === "connected") {
    try {
      const answer = await callRailway("/v1/status/integrations", {});
      railway = { reachable: true, ...(answer?.data ?? {}) };
    } catch {
      railway = { reachable: false };
    }
  }
  return { base44, railway };
});
