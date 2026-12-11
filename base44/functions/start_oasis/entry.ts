import { getCaller, requireStaffRetailer } from "../../shared/auth.ts";
import { recordEvent } from "../../shared/events.ts";
import { loadOwned } from "../../shared/groups.ts";
import { oasisConfig, oasisPostMessage } from "../../shared/oasis.ts";
import { withOperation } from "../../shared/operations.ts";
import { buildPlanRequest } from "../../shared/planner.ts";
import { scrubText } from "../../shared/privacy.ts";
import { ApiError, handle, isString, maxLength, required, validate } from "../../shared/response.ts";

// Staff-only. Asks the Oasis Planner to group a batch's ungrouped questions for
// one product variant and draft a brief per group. Returns promptly with
// { request_id, status: "pending" }; poll get_oasis_status.
// The request is saved before anything is sent. Questions go out scrubbed, with
// opaque ids (q1, q2, ...). retry_of_request_id marks an intentional new attempt
// after a failed request (use a new operation_id).
const ACTIVE = ["suggested", "reviewed", "task_approved"];
const MAX_QUESTIONS = 200;
const DEADLINE_MS = 6 * 60 * 1000;

export default handle(async ({ req, input }) => {
  const caller = await getCaller(req);
  requireStaffRetailer(caller);
  validate(input, {
    product_id: [required(), isString(), maxLength(64)],
    batch_id: [required(), isString(), maxLength(64)],
    operation_id: [required(), isString(), maxLength(100)],
    retry_of_request_id: [isString(), maxLength(64)],
  });
  const product = await loadOwned(caller, "Product", input.product_id);
  const batch = await loadOwned(caller, "ImportBatch", input.batch_id);
  const cfg = await oasisConfig(caller.base44);
  if (!cfg.api_key || !cfg.room_id || !cfg.planner_agent_id) {
    throw new ApiError("invalid_state", "Oasis isn't set up yet: an admin runs oasis_setup (and OASIS_API_KEY must be set).");
  }
  const db = caller.base44.asServiceRole.entities;

  if (input.retry_of_request_id) {
    const prev = await loadOwned(caller, "OasisRequest", input.retry_of_request_id);
    if (prev.product_id !== product.id || prev.batch_id !== batch.id) {
      throw new ApiError("invalid_input", "retry_of_request_id must be a request for the same product and batch.");
    }
    if (prev.status !== "failed") {
      throw new ApiError("invalid_state", prev.status === "pending" ? "That request is still running." : "That request already succeeded: start a new one without retry_of_request_id.");
    }
  }

  return withOperation(caller, { function_name: "start_oasis", operation_id: input.operation_id, retailer_id: product.retailer_id }, async () => {
    const questions = await db.Question.filter({ retailer_id: product.retailer_id, product_id: product.id, batch_id: batch.id }, "asked_at", 1000);
    const active = await db.QuestionGroup.filter({ retailer_id: product.retailer_id, product_id: product.id, status: ACTIVE }, "-created_date", 500);
    const taken = new Set(active.flatMap((g) => g.member_question_ids ?? []));
    const open = questions.filter((q) => !taken.has(q.id)).slice(0, MAX_QUESTIONS);
    if (open.length === 0) {
      throw new ApiError("invalid_state", "Every question in this batch for this product is already in a group.");
    }

    const correlation_token = `crt-${crypto.randomUUID()}`;
    const { content, question_id_map } = buildPlanRequest({
      token: correlation_token,
      product,
      questions: open.map((q) => ({ id: q.id, question_text: scrubText(q.question_text).text })),
    });
    const request = await db.OasisRequest.create({
      retailer_id: product.retailer_id,
      product_id: product.id,
      batch_id: batch.id,
      operation_id: input.operation_id,
      correlation_token,
      status: "pending",
      source_question_ids: open.map((q) => q.id),
      question_id_map: JSON.stringify(question_id_map),
      attempts: 1,
      polls: 0,
      retry_of_request_id: input.retry_of_request_id ?? null,
      deadline_at: new Date(Date.now() + DEADLINE_MS).toISOString(),
    });
    await recordEvent(caller, { retailer_id: product.retailer_id, entity: "OasisRequest", entity_id: request.id, to_status: "pending", note: `${open.length} questions` });

    const sent = await oasisPostMessage(cfg.api_key, cfg.room_id, {
      content,
      mentions: [cfg.planner_agent_id],
      idempotency_key: `creatory-plan-${request.id}`,
    });
    if (!sent.ok || typeof sent.body?.id !== "string") {
      const last_error = `Oasis refused the request (status ${sent.status}).`;
      await db.OasisRequest.update(request.id, { status: "failed", last_error });
      await recordEvent(caller, { retailer_id: product.retailer_id, entity: "OasisRequest", entity_id: request.id, from_status: "pending", to_status: "failed", note: last_error });
      return { request_id: request.id, status: "failed", error_message: last_error };
    }
    await db.OasisRequest.update(request.id, { request_message_id: sent.body.id });
    return { request_id: request.id, status: "pending", question_count: open.length };
  });
});
