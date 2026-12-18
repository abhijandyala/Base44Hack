import { allowFields, getUser } from "../../shared/access.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { readAsk, recordAsk } from "../../shared/v1/ask.ts";
import { matchProduct, readProductInput, WIDGET_KEY } from "../../shared/v1/widget.ts";

// Public, from the widget: a shopper asks the brand's owners a question. It becomes
// a suggested question for the product (or bumps one already asked). An email is
// kept only with consent, to send one note when an answer is published.
// 5 an hour per IP. Demo brands only off live.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  await rateLimit(caller, { name: "ask_owners", limit: 5, windowSeconds: 3600, by: "ip" });
  const data = allowFields(input, ["widget_key", "product", "question_text", "email", "consent"]);
  const notFound = () => new ApiError("not_found", "That widget key doesn't match a brand.");
  if (typeof data.widget_key !== "string" || !WIDGET_KEY.test(data.widget_key)) throw notFound();
  const product = readProductInput(data.product);
  if (product.error) throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "product", message: product.error }] });
  const ask = readAsk(data);
  if (ask.error) throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [ask.error] });

  const db = caller.base44.asServiceRole.entities;
  const [brand] = await db.Brand.filter({ widget_key: data.widget_key }, undefined, 1);
  if (!brand || brand.status === "suspended" || (brand.is_demo && marketContext(caller, req).isLive)) throw notFound();
  const found = matchProduct(await db.BrandProduct.filter({ brand_id: brand.id }, "-created_date", 500), product);
  if (!found) throw new ApiError("not_found", "This page isn't one of the brand's products yet.", { reason: "unknown_product" });
  await recordAsk(db, { brand, product: found, text: ask.text, email: ask.email });
  return { received: true, will_email: !!ask.email };
});
