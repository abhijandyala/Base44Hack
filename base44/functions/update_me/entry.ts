import { allowFields, getUser, requireSignedIn } from "../../shared/access.ts";
import { ApiError, handle, isBoolean, oneOf, validate } from "../../shared/response.ts";
import { loadMe } from "../../shared/v1/me.ts";

// Changes the caller's own settings: the side the app opens on, and optional emails.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  const patch = allowFields(input, ["active_mode", "email_prefs"]);
  validate(patch, { active_mode: [oneOf(["brand", "creator"])] });
  if (patch.email_prefs !== undefined) {
    const prefs = patch.email_prefs;
    if (prefs === null || typeof prefs !== "object" || Array.isArray(prefs)) {
      throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "email_prefs", message: "email_prefs must be an object" }] });
    }
    const clean = allowFields(prefs, ["marketing", "digests"]);
    validate(clean, { marketing: [isBoolean()], digests: [isBoolean()] });
    patch.email_prefs = { ...(caller.user.email_prefs ?? { marketing: false, digests: true }), ...clean };
  }
  if (Object.keys(patch).length === 0) {
    throw new ApiError("invalid_input", "Nothing to change.");
  }
  await caller.base44.auth.updateMe(patch);
  const me = await loadMe(caller.base44.asServiceRole.entities, { ...caller, user: { ...caller.user, ...patch } });
  return { user: me.user };
});
