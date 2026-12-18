import { allowFields, getUser } from "../../shared/access.ts";
import { creatorForRead } from "../../shared/v1/creator-read.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { BRAND_CATEGORIES } from "../../shared/v1/site.ts";
import { matchesSearch, PUBLIC_MAX_PAGE, PUBLIC_PAGE } from "../../shared/v1/public-postings.ts";
import { listedPostings } from "../../shared/v1/public-read.ts";
import { liveItems, rankJobs } from "../../shared/v1/marketplace.ts";

const invalid = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

// Open jobs for a signed-in creator: jobs for things they own first, then how well
// they match each job's rules (meets, unknown, does not meet), then newest. Same
// fields as list_public_postings plus owns_item, match, match_rules and my_submission.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["creator_id", "for_my_items", "category", "q", "cursor", "limit"]);
  const { creator } = await creatorForRead(caller, req, data.creator_id);
  if (data.for_my_items !== undefined && typeof data.for_my_items !== "boolean") throw invalid("for_my_items", "for_my_items must be true or false");
  if (data.category !== undefined && !BRAND_CATEGORIES.includes(data.category)) throw invalid("category", `category must be one of ${BRAND_CATEGORIES.join(", ")}`);
  if (data.q !== undefined && (typeof data.q !== "string" || data.q.length > 100)) throw invalid("q", "q must be at most 100 characters");
  const limit = data.limit === undefined ? PUBLIC_PAGE : Number(data.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > PUBLIC_MAX_PAGE) throw invalid("limit", `limit must be 1 to ${PUBLIC_MAX_PAGE}`);
  const offset = data.cursor === undefined ? 0 : Number(data.cursor);
  if (!Number.isInteger(offset) || offset < 0 || offset > 5000) throw invalid("cursor", "cursor is not valid");
  await rateLimit(caller, { name: "list_marketplace", limit: 600, windowSeconds: 600 });

  const db = caller.base44.asServiceRole.entities;
  const [listed, items, submissions] = await Promise.all([
    listedPostings(caller, req),
    db.Ownership.filter({ creator_id: creator.id }, "-created_date", 200),
    db.Submission.filter({ creator_id: creator.id }, "-created_date", 200),
  ]);
  const all = rankJobs(listed, { items: liveItems(items), attributes: creator.attributes ?? [], submissions });
  const filtered = all.filter((j) => (!data.for_my_items || j.owns_item) && (!data.category || j.brand.category === data.category) && matchesSearch(j, data.q));
  return {
    items: filtered.slice(offset, offset + limit),
    next_cursor: filtered.length > offset + limit ? String(offset + limit) : null,
    total: filtered.length,
    owned_total: all.filter((j) => j.owns_item).length,
  };
});
