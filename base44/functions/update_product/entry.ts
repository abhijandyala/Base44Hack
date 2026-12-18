import { allowFields, getById, getUser, isRecordId, requireBrandMember, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { appIdFrom } from "../../shared/v1/ownership-proof.ts";
import { productOut, productPatch } from "../../shared/v1/products.ts";

// A brand teammate fixes a product's title, image or variants, or archives it.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  const data = allowFields(input, ["product_id", "title", "image_url", "variants", "status"]);
  if (!isRecordId(data.product_id)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "product_id", message: "product_id is required" }] });
  }
  const db = caller.base44.asServiceRole.entities;
  const product = await getById(db.BrandProduct, data.product_id);
  if (!product || product.is_demo) throw new ApiError("not_found", "That product doesn't exist.");
  try {
    await requireBrandMember(caller, product.brand_id);
  } catch (error) {
    // Someone else's product: answer as if it didn't exist.
    if (error?.code === "forbidden" && !error.extras?.reason) throw new ApiError("not_found", "That product doesn't exist.");
    throw error;
  }
  await rateLimit(caller, { name: "update_product", limit: 120, windowSeconds: 3600 });
  const { product_id: _id, ...fields } = data;
  const patch = productPatch(fields, { appId: appIdFrom(req), current: product.image_url });
  if (Object.keys(patch).length === 0) return { product: productOut(product) };
  await db.BrandProduct.update(product.id, patch);
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: "product.update", target_kind: "product", target_id: product.id, after: patch });
  return { product: productOut({ ...product, ...patch }) };
});
