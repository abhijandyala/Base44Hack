import { allowFields, getUser } from "../../shared/access.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { eventsUrl, statsTokenFor } from "../../shared/railway.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { brandForWidget, matchProduct, readProductInput, WIDGET_KEY, widgetAnswers } from "../../shared/v1/widget.ts";

// Public: what the answer widget on a brand's product page shows. The widget key
// names the brand (it's public, in the page's script tag); the product is found by
// Shopify id, SKU or page address. Only published answers placed on the widget.
// 120 a minute per IP. Demo brands answer only off live (localhost and staging).
// ask_enabled: the widget shows its Ask owners box when the page is a known product.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  await rateLimit(caller, { name: "get_widget_answers", limit: 120, windowSeconds: 60, by: "ip" });
  const data = allowFields(input, ["widget_key", "product", "variant_id"]);
  const notFound = () => new ApiError("not_found", "That widget key doesn't match a brand.");
  if (typeof data.widget_key !== "string" || !WIDGET_KEY.test(data.widget_key)) throw notFound();
  const product = readProductInput(data.product);
  if (product.error) throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "product", message: product.error }] });

  const db = caller.base44.asServiceRole.entities;
  const [brand] = await db.Brand.filter({ widget_key: data.widget_key }, undefined, 1);
  if (!brand || brand.status === "suspended" || (brand.is_demo && marketContext(caller, req).isLive)) throw notFound();
  const found = matchProduct(await db.BrandProduct.filter({ brand_id: brand.id }, "-created_date", 500), product);
  const answers = found ? await widgetAnswers(db, { brand, product: found }) : [];
  // Play counting (card 5): each answer's stats token for Railway's /public/events.
  const url = eventsUrl();
  for (const a of answers) a.stats_token = url ? await statsTokenFor(a.id, brand.id) : null;
  return {
    brand: brandForWidget(brand),
    product: found ? { id: found.id, title: found.title ?? null } : null,
    answers,
    ask_enabled: !!found,
    events_url: url && answers.some((a) => a.stats_token) ? url : null,
  };
});
