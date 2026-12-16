import { createClientFromRequest } from "npm:@base44/sdk";
import { isRecordId } from "../../shared/access.ts";
import { disclosurePng } from "../../shared/v1/overlay-png.ts";

// The "Paid by [Brand]" label Mux burns into public answers: GET ?brand=<brand id>
// answers a PNG. Public (Mux fetches it); it shows only the brand's name, which is
// public anyway. Unknown or demo brands answer 404.
export default async (req) => {
  const id = new URL(req.url).searchParams.get("brand") ?? "";
  if (req.method !== "GET" || !isRecordId(id)) return new Response("Not found", { status: 404 });
  const db = createClientFromRequest(req).asServiceRole.entities;
  const [brand] = await db.Brand.filter({ id });
  if (!brand || brand.is_demo) return new Response("Not found", { status: 404 });
  const png = await disclosurePng(brand.name);
  return new Response(png, { headers: { "content-type": "image/png", "cache-control": "public, max-age=3600" } });
};
