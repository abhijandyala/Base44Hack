import { getUser, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { handle } from "../../shared/response.ts";
import { ACCEPT_LIMIT, acceptTerms } from "../../shared/v1/legal.ts";
import { myBrands } from "../../shared/v1/me.ts";

// Accepts the current version of one or more legal documents (Phase 10 card 5; all DRAFTS
// for the lawyer). In: { terms_version?, privacy_version?, creator_version?, brand_version?,
// brand_id? }. Each version must be the current one (else invalid_input:terms_outdated).
// The brand agreement needs an active admin or owner of brand_id; the creator agreement the
// caller's own creator profile. Saves a LegalAcceptance row and an AuditLog row per new
// acceptance. Out: { versions, accepted, brand_accepted, needs_prompt }, the same as get_me's
// legal block (brand_accepted over all the caller's brands, not just the one accepted now).
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, ACCEPT_LIMIT);
  const brands = await myBrands(caller.base44.asServiceRole.entities, caller.user_id);
  return acceptTerms(caller, input, { brands });
});
