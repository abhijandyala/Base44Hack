import { getCaller, requireSignedIn, requireStaff } from "../../shared/auth.ts";
import { handle, isArray, isString, maxItems, maxLength, oneOf, validate } from "../../shared/response.ts";

// Diagnostic function, not part of the product contract.
// Signed in: 200 { data: { user_email, retailer_id, is_staff, echo? } }. Signed out: 401.
// Optional probe inputs exercise the shared helpers:
//   echo: text, at most 40 characters      tags: list, at most 3 items
//   mode: "ok" | "throw"  ("throw" raises an internal error to prove nothing leaks)
//   check_retailer_id: runs the staff-only check for that retailer (401 when not staff)

export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getCaller(req));

  validate(input, {
    mode: [oneOf(["ok", "throw"])],
    echo: [isString(), maxLength(40)],
    tags: [isArray(), maxItems(3)],
    check_retailer_id: [isString(), maxLength(64)],
  });

  if (input.mode === "throw") {
    throw new Error("ping probe: internal detail that must not reach the caller");
  }
  if (input.check_retailer_id !== undefined) {
    requireStaff(caller, input.check_retailer_id);
  }

  const data = {
    user_email: caller.email,
    retailer_id: caller.retailer_ids[0] ?? null,
    is_staff: caller.retailer_ids.length > 0,
  };
  return input.echo === undefined ? data : { ...data, echo: input.echo };
});
