import { allowFields, getUser, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { refuseSuspended } from "../../shared/v1/admin.ts";
import { activeItems, AGE_RANGES, FIRST_NAME, missingParts, normalizeAttributes, normalizeRegion, profileOut, statusFor } from "../../shared/v1/creator-profile.ts";
import { isOwnImage } from "../../shared/v1/me.ts";
import { appIdFrom } from "../../shared/v1/ownership-proof.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";

// Phase 4: creates (first call, first name required) or updates the caller's own
// creator profile: first name only, photo, coarse region, age range, and attributes
// from the fixed key list with Public / Brands I apply to / Hidden each (body
// measurements default to Brands I apply to). attributes replaces the whole list.
// Active once it has a first name and photo; `missing` lists photo / intro /
// owned_item for the profile-complete pill.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "save_creator_profile", limit: 60, windowSeconds: 3600 });
  const data = allowFields(input, ["first_name", "photo_url", "region", "age_range", "attributes"]);
  const patch = {};
  const field_errors = [];
  if (data.first_name !== undefined) {
    const name = typeof data.first_name === "string" ? data.first_name.trim() : "";
    if (!FIRST_NAME.test(name)) field_errors.push({ field: "first_name", message: "first_name must be one name, letters only (no last name)" });
    else patch.first_name = name;
  }
  if (data.age_range !== undefined) {
    if (data.age_range !== null && !AGE_RANGES.includes(data.age_range)) field_errors.push({ field: "age_range", message: `age_range must be one of ${AGE_RANGES.join(", ")}` });
    else patch.age_range = data.age_range ?? "";
  }
  if (field_errors.length > 0) throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors });
  if (data.region !== undefined) patch.region = normalizeRegion(data.region);
  if (data.attributes !== undefined) patch.attributes = normalizeAttributes(data.attributes);

  const db = caller.base44.asServiceRole.entities;
  const [existing] = await db.CreatorProfile.filter({ user_id: caller.user_id });
  if (existing?.status === "suspended") throw new ApiError("forbidden", "Your creator account is suspended.", { reason: "suspended" });
  // A photo uploaded to this app, or the one already saved; never another host.
  if (data.photo_url !== undefined) {
    if (!isOwnImage(data.photo_url, { appId: appIdFrom(req), current: existing?.photo_url })) {
      throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "photo_url", message: "photo_url must be an uploaded photo" }] });
    }
    patch.photo_url = data.photo_url;
  }
  // A suspended person (Phase 10) can't start a new creator profile either.
  if (!existing) await refuseSuspended(db, caller);
  if (!existing && !patch.first_name) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "first_name", message: "first_name is required" }] });
  }

  const merged = { ...(existing ?? {}), ...patch };
  const status = statusFor(merged);
  let profile;
  if (existing) {
    profile = { ...existing, ...((await db.CreatorProfile.update(existing.id, { ...patch, status })) ?? {}), ...patch, status };
  } else {
    profile = await db.CreatorProfile.create({ user_id: caller.user_id, ...patch, status, intro: { status: "none" }, stats: { approved: 0 }, payouts_ready: false, earnings: { expected: 0, clearing: 0, available: 0, paid: 0 } });
    try {
      await caller.base44.auth.updateMe({ active_mode: "creator" });
    } catch (error) {
      console.warn("save_creator_profile: couldn't set active_mode", error?.message);
    }
    try {
      await notify(caller, { user_id: caller.user_id, email: caller.email, event: "welcome", data: { side: "creator", name: merged.first_name }, app_url: appUrlFrom(req) });
    } catch (error) {
      console.warn("save_creator_profile: welcome notification failed", error?.message);
    }
  }
  const owned = activeItems(await db.Ownership.filter({ creator_id: profile.id }, "-created_date", 60));
  const out = profileOut(profile);
  // `creator` kept for screens written against the Phase 2 shape.
  return { profile: out, missing: missingParts(profile, owned.length), creator: { id: out.id, status: out.status, first_name: out.first_name, photo_url: out.photo_url } };
});
