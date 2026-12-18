import { allowFields, getById, getUser, isRecordId, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { activeItems, liveSubmissionFor, myItem, OWNED_SINCE, ownedOut, sameItem } from "../../shared/v1/creator-profile.ts";

const bad = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });
const clean = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const blank = (v) => v === null || v === "";

// Edits one of the caller's own items: label, size/variant, owned since, visibility,
// or the linked product (product_id: a Creatory product, or null to unlink). Changing
// the product resets the ownership proof, and isn't allowed while a live submission
// uses the item.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "update_owned_item", limit: 200, windowSeconds: 3600 });
  const data = allowFields(input, ["ownership_id", "product_id", "item_label", "variant_label", "owned_since", "visibility"]);
  const { db, creator, item } = await myItem(caller, data.ownership_id, { isRecordId, getById, ApiError });
  const patch = {};

  if (data.product_id !== undefined && (data.product_id || null) !== (item.product_id || null)) {
    if (await liveSubmissionFor(db, item.id)) throw new ApiError("invalid_state", "A video you sent uses this item, so its product can't change.", { reason: "in_use" });
    if (blank(data.product_id)) {
      patch.product_id = "";
      patch.brand_id = "";
    } else {
      if (!isRecordId(data.product_id)) throw bad("product_id", "product_id is not valid");
      const product = await getById(db.BrandProduct, data.product_id);
      const brand = product ? await getById(db.Brand, product.brand_id) : null;
      if (!product || product.status !== "active" || brand?.status !== "active") throw new ApiError("not_found", "That product isn't on Creatory.");
      patch.product_id = product.id;
      patch.brand_id = product.brand_id;
      if (data.item_label === undefined) patch.item_label = clean(product.title, 80);
    }
    patch.proof = { status: "none" };
  }
  if (data.item_label !== undefined) {
    const label = clean(data.item_label, 80);
    if (label.length < 2) throw bad("item_label", "Say what the item is, like Patagonia Torrentshell 3L");
    patch.item_label = label;
  }
  if (data.variant_label !== undefined) patch.variant_label = blank(data.variant_label) ? "" : clean(data.variant_label, 40);
  if (data.owned_since !== undefined) {
    if (blank(data.owned_since)) patch.owned_since = "";
    else {
      if (typeof data.owned_since !== "string" || !OWNED_SINCE.test(data.owned_since)) throw bad("owned_since", "owned_since must look like 2024-05");
      const [y, m] = data.owned_since.split("-").map(Number);
      if (Date.UTC(y, m - 1, 1) > Date.now()) throw bad("owned_since", "owned_since can't be in the future");
      patch.owned_since = data.owned_since;
    }
  }
  if (data.visibility !== undefined) {
    if (!["public", "brands_applied"].includes(data.visibility)) throw bad("visibility", "visibility must be public or brands_applied");
    patch.visibility = data.visibility;
  }
  if (Object.keys(patch).length === 0) return { ownership: ownedOut(item) };

  const next = { ...item, ...patch };
  const others = activeItems(await db.Ownership.filter({ creator_id: creator.id }, "-created_date", 500)).filter((o) => o.id !== item.id);
  if (others.some((o) => sameItem(o, next))) throw new ApiError("invalid_input", "That item is already on your list.", { reason: "duplicate", field_errors: [{ field: "item_label", message: "That item is already on your list." }] });
  const saved = await db.Ownership.update(item.id, patch);
  return { ownership: ownedOut({ ...next, ...(saved ?? {}), ...patch }) };
});
