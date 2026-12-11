import { getCaller, requireStaffRetailer } from "../../shared/auth.ts";
import { ApiError, handle, isString, maxLength, validate } from "../../shared/response.ts";
import { outreachView } from "../../shared/outreach.ts";
import { batchView, groupView, productView, questionView, taskStaffView } from "../../shared/views.ts";

// Staff-only, read-only. Everything the brand's workspace screen needs for the
// caller's retailer, optionally narrowed to one product and/or one batch.
//   { product_id?, batch_id? } ->
//   { retailer, products, batches, questions, groups, tasks, outreach, limits }
// products and batches are always the retailer's full lists, so selectors stay
// filled; questions, groups and tasks follow the filters. Newest first.
const LIMIT = 500;

export default handle(async ({ req, input }) => {
  const caller = await getCaller(req);
  const retailer_id = requireStaffRetailer(caller);
  validate(input, {
    product_id: [isString(), maxLength(64)],
    batch_id: [isString(), maxLength(64)],
  });

  const db = caller.base44.asServiceRole.entities;
  const [retailer] = await db.Retailer.filter({ id: retailer_id });
  const products = await db.Product.filter({ retailer_id }, "product_key", LIMIT);
  const batches = await db.ImportBatch.filter({ retailer_id }, "-created_date", LIMIT);

  // Ids from another retailer look exactly like ids that don't exist.
  if (input.product_id && !products.some((p) => p.id === input.product_id)) {
    throw new ApiError("not_found", "That product does not exist.");
  }
  if (input.batch_id && !batches.some((b) => b.id === input.batch_id)) {
    throw new ApiError("not_found", "That import batch does not exist.");
  }

  const scope = { retailer_id };
  if (input.product_id) scope.product_id = input.product_id;
  if (input.batch_id) scope.batch_id = input.batch_id;

  const questions = await db.Question.filter(scope, "-created_date", LIMIT);
  const groups = await db.QuestionGroup.filter(scope, "-created_date", LIMIT);

  // Tasks belong to groups; narrow them through the groups in scope when filtered.
  let tasks = await db.FilmTask.filter(input.product_id ? { retailer_id, product_id: input.product_id } : { retailer_id }, "-created_date", LIMIT);
  if (input.batch_id) {
    const groupIds = new Set(groups.map((g) => g.id));
    tasks = tasks.filter((t) => groupIds.has(t.group_id));
  }

  const outreach = await db.OasisOutreach.filter({ retailer_id }, "-created_date", 50);

  return {
    retailer: retailer ? { id: retailer.id, name: retailer.name, is_demo: retailer.is_demo ?? false } : { id: retailer_id, name: null, is_demo: false },
    products: products.map(productView),
    batches: batches.map(batchView),
    questions: questions.map(questionView),
    groups: groups.map(groupView),
    tasks: tasks.map(taskStaffView),
    outreach: outreach.map(outreachView),
    limits: { per_list: LIMIT, truncated: [questions, groups, tasks].some((list) => list.length >= LIMIT) },
  };
});
