import { allowFields, getUser, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle, isString, maxLength, validate } from "../../shared/response.ts";
import { isHttpsUrl } from "../../shared/v1/me.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";

// Phase 2 (smallest version): creates or updates the caller's own creator profile
// with a first name and photo. A profile with both is active; Phase 4 adds region,
// age range, attributes, the intro video and the "one owned item" rule.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "save_creator_profile", limit: 30, windowSeconds: 3600 });
  const data = allowFields(input, ["first_name", "photo_url"]);
  validate(data, { first_name: [isString(), maxLength(40)], photo_url: [isString()] });
  const field_errors = [];
  if (data.first_name !== undefined) {
    data.first_name = data.first_name.trim();
    if (!/^[\p{L}][\p{L}'-]{0,39}$/u.test(data.first_name)) {
      field_errors.push({ field: "first_name", message: "first_name must be one name, letters only (no last name)" });
    }
  }
  if (data.photo_url !== undefined && !isHttpsUrl(data.photo_url)) {
    field_errors.push({ field: "photo_url", message: "photo_url must be an uploaded photo" });
  }
  if (field_errors.length > 0) throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors });

  const db = caller.base44.asServiceRole.entities;
  const [existing] = await db.CreatorProfile.filter({ user_id: caller.user_id });
  if (existing?.status === "suspended") {
    throw new ApiError("forbidden", "Your creator account is suspended.", { reason: "suspended" });
  }
  if (!existing && (!data.first_name || !data.photo_url)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", {
      field_errors: [
        ...(!data.first_name ? [{ field: "first_name", message: "first_name is required" }] : []),
        ...(!data.photo_url ? [{ field: "photo_url", message: "photo_url is required" }] : []),
      ],
    });
  }
  const merged = { ...(existing ?? {}), ...data };
  const status = merged.first_name && merged.photo_url ? "active" : "onboarding";
  const profile = existing
    ? await db.CreatorProfile.update(existing.id, { ...data, status })
    : await db.CreatorProfile.create({ user_id: caller.user_id, ...data, status, stats: { approved: 0 }, payouts_ready: false, earnings: { expected: 0, clearing: 0, available: 0, paid: 0 } });
  if (!existing) {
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
  const saved = { ...merged, ...(profile ?? {}), status };
  return { creator: { id: saved.id ?? existing?.id, status, first_name: saved.first_name, photo_url: saved.photo_url } };
});
