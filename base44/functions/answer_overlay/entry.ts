import { createClientFromRequest } from "npm:@base44/sdk";
import { clientIp, isRecordId } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { disclosurePng } from "../../shared/v1/overlay-png.ts";

// The "Paid by [Brand]" label Mux burns into public answers: GET ?brand=<brand id>
// answers a PNG. Public (Mux fetches it); it shows only an active brand's name, which is
// public anyway. Unknown, demo, onboarding and suspended brands answer 404, like every
// other public read. 120 a minute per IP.
export default async (req) => {
  const id = new URL(req.url).searchParams.get("brand") ?? "";
  if (req.method !== "GET" || !isRecordId(id)) return new Response("Not found", { status: 404 });
  try {
    await rateLimit({ ip: clientIp(req) }, { name: "answer_overlay", limit: 120, windowSeconds: 60, by: "ip" });
  } catch (error) {
    if (error?.code !== "rate_limited") throw error;
    const retry = String(error.extras?.retry_after_seconds ?? 60);
    return Response.json({ code: "rate_limited", message: "Too many tries. Wait a moment and try again." }, { status: 429, headers: { "retry-after": retry } });
  }
  const db = createClientFromRequest(req).asServiceRole.entities;
  const [brand] = await db.Brand.filter({ id });
  if (!brand || brand.is_demo || brand.status !== "active") return new Response("Not found", { status: 404 });
  const png = await disclosurePng(brand.name);
  return new Response(png, { headers: { "content-type": "image/png", "cache-control": "public, max-age=3600" } });
};
