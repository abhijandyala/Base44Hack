import { getUser } from "../../shared/access.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { runUnsubscribe } from "../../shared/v1/email-prefs.ts";

// Turns off the digest emails (discovery_ready, posting_match) for the user a signed
// unsubscribe link names. Works signed out: the token is the only proof (email-prefs.ts).
// POST only, so a mail scanner that opens the link changes nothing:
//   - the /unsubscribe page sends { token } as JSON when the person presses the button;
//   - mail apps' one-click unsubscribe (RFC 8058) POSTs "List-Unsubscribe=One-Click" as a
//     form to this function's URL with ?token=… (the List-Unsubscribe header).
// A bad or made-up token, or one replaced since (digests turned back on), is refused (401
// link_invalid). Rate limits (email-prefs.ts): a signed link 10 an hour per link, from any IP
// (mail providers send one-click POSTs from shared servers); everything else 30 an hour per
// IP, before any lookup. Also { action: "test_token" } for a signed-in admin off live.
export default handle(
  async ({ req }) => {
    if (req.method !== "POST") throw new ApiError("invalid_input", "Open the link from the email and press the button.");
    const caller = await getUser(req);

    let input = {};
    const type = req.headers.get("content-type") ?? "";
    const raw = (await req.text()).slice(0, 4000);
    if (type.includes("application/json") && raw.trim() !== "") {
      try {
        input = JSON.parse(raw);
      } catch {
        throw new ApiError("invalid_input", "The request body must be valid JSON.");
      }
      if (input === null || typeof input !== "object" || Array.isArray(input)) throw new ApiError("invalid_input", "The request body must be a JSON object.");
    }
    const fromUrl = new URL(req.url).searchParams.get("token");
    const body = {
      ...(input.action !== undefined ? { action: input.action } : {}),
      token: typeof input.token === "string" ? input.token : fromUrl ?? undefined,
    };
    try {
      return await runUnsubscribe(body, {
        db: caller.base44.asServiceRole.entities,
        caller,
        isLive: marketContext(caller, req).isLive,
        limit: (rule) => rateLimit(caller, rule),
      });
    } catch (error) {
      if (error?.isRefusal) throw new ApiError(error.code, error.message, error.reason ? { reason: error.reason } : {});
      throw error;
    }
  },
  { parseJson: false },
);
