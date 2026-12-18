import { allowFields, getUser } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { BRAND_CATEGORIES } from "../../shared/v1/site.ts";
import { matchesSearch, PUBLIC_MAX_PAGE, PUBLIC_PAGE, publicListItem } from "../../shared/v1/public-postings.ts";
import { listedPostings } from "../../shared/v1/public-read.ts";

const invalid = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

// Open postings for anyone, newest first. category is the brand's category; q matches
// the question, product and brand. cursor is the offset as a string. Returns total so
// the page can show "first jobs drop soon" when there are none, never an empty grid.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["category", "q", "cursor", "limit"]);
  if (data.category !== undefined && !BRAND_CATEGORIES.includes(data.category)) throw invalid("category", `category must be one of ${BRAND_CATEGORIES.join(", ")}`);
  if (data.q !== undefined && (typeof data.q !== "string" || data.q.length > 100)) throw invalid("q", "q must be at most 100 characters");
  const limit = data.limit === undefined ? PUBLIC_PAGE : Number(data.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > PUBLIC_MAX_PAGE) throw invalid("limit", `limit must be 1 to ${PUBLIC_MAX_PAGE}`);
  const offset = data.cursor === undefined ? 0 : Number(data.cursor);
  if (!Number.isInteger(offset) || offset < 0 || offset > 5000) throw invalid("cursor", "cursor is not valid");
  await rateLimit(caller, { name: "list_public_postings", limit: 600, windowSeconds: 600 });

  const all = (await listedPostings(caller, req)).map(({ posting, brand, product }) => publicListItem(posting, { brand, product }));
  const items = all.filter((i) => (!data.category || i.brand.category === data.category) && matchesSearch(i, data.q));
  return {
    items: items.slice(offset, offset + limit),
    next_cursor: items.length > offset + limit ? String(offset + limit) : null,
    total: items.length,
  };
});
