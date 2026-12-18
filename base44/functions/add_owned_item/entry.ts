import { allowFields, getById, getUser, isRecordId, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { activeItems, MAX_OWNED, OWNED_SINCE, ownedOut, sameItem } from "../../shared/v1/creator-profile.ts";

const bad = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });
const clean = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// "What do you own?": adds one item to the caller's own list, either a Creatory
// product (product_id, so matching works) or a typed item (item_label) when the
// brand isn't on Creatory yet. Works while the profile is still onboarding.
// search_products finds the product_id; list/update/remove are the My stuff screen.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "add_owned_item", limit: 120, windowSeconds: 3600 });
  const data = allowFields(input, ["product_id", "item_label", "variant_label", "owned_since", "visibility"]);
  const db = caller.base44.asServiceRole.entities;
  const [creator] = await db.CreatorProfile.filter({ user_id: caller.user_id });
  if (!creator) throw new ApiError("invalid_state", "Set up your creator profile first.", { reason: "no_profile" });
  if (creator.status === "suspended") throw new ApiError("forbidden", "Your creator account is suspended.", { reason: "suspended" });

  const row = { creator_id: creator.id, visibility: data.visibility ?? "brands_applied" };
  if (!["public", "brands_applied"].includes(row.visibility)) throw bad("visibility", "visibility must be public or brands_applied");
  if (data.product_id !== undefined && data.product_id !== null && data.product_id !== "") {
    if (!isRecordId(data.product_id)) throw bad("product_id", "product_id is not valid");
    const product = await getById(db.BrandProduct, data.product_id);
    const brand = product ? await getById(db.Brand, product.brand_id) : null;
    if (!product || product.status !== "active" || brand?.status !== "active") throw new ApiError("not_found", "That product isn't on Creatory.");
    row.product_id = product.id;
    row.brand_id = product.brand_id;
    row.item_label = clean(data.item_label, 80) || clean(product.title, 80);
  } else {
    row.item_label = clean(data.item_label, 80);
    if (row.item_label.length < 2) throw bad("item_label", "Say what the item is, like Patagonia Torrentshell 3L");
  }
  if (data.variant_label !== undefined && data.variant_label !== null && data.variant_label !== "") {
    row.variant_label = clean(data.variant_label, 40);
  }
  if (data.owned_since !== undefined && data.owned_since !== null && data.owned_since !== "") {
    if (typeof data.owned_since !== "string" || !OWNED_SINCE.test(data.owned_since)) throw bad("owned_since", "owned_since must look like 2024-05");
    const [y, m] = data.owned_since.split("-").map(Number);
    if (Date.UTC(y, m - 1, 1) > Date.now()) throw bad("owned_since", "owned_since can't be in the future");
    row.owned_since = data.owned_since;
  }

  const mine = activeItems(await db.Ownership.filter({ creator_id: creator.id }, "-created_date", 500));
  if (mine.length >= MAX_OWNED) throw new ApiError("invalid_state", `You can list up to ${MAX_OWNED} items.`, { reason: "too_many_items" });
  const twin = mine.find((o) => sameItem(o, row));
  if (twin) throw new ApiError("invalid_input", "That item is already on your list.", { reason: "duplicate", field_errors: [{ field: "item_label", message: "That item is already on your list." }] });
  const ownership = await db.Ownership.create({ ...row, proof: { status: "none" } });
  return { ownership: ownedOut(ownership) };
});
