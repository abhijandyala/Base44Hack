import { getCaller, requireAdmin } from "../../shared/auth.ts";
import { callRailway, RailwayCallError } from "../../shared/railway.ts";
import { ApiError, handle } from "../../shared/response.ts";

// Admin-only connection check: makes one signed call to the Railway service's
// /v1/ping and reports how long it took. Sends nothing secret; the signing secret
// stays in this app's secrets (SIGNING_SECRET_BASE44_TO_RAILWAY).
export default handle(async ({ req }) => {
  const caller = await getCaller(req);
  requireAdmin(caller);
  const started = Date.now();
  try {
    const answer = await callRailway("/v1/ping", { from: "base44", at: new Date().toISOString() });
    return { ok: answer?.ok === true && answer?.pong === true, ms: Date.now() - started, railway: answer };
  } catch (error) {
    if (error instanceof RailwayCallError) {
      throw new ApiError("temporary_failure", `Railway answered ${error.status}.`);
    }
    if (error instanceof Error && error.message.endsWith("is not set")) {
      throw new ApiError("invalid_state", "This app isn't connected to Railway yet.");
    }
    throw error;
  }
});
