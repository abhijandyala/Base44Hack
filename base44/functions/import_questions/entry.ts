import { getCaller, requireStaffRetailer } from "../../shared/auth.ts";
import { withOperation } from "../../shared/operations.ts";
import { hashShopperRef, scrubText } from "../../shared/privacy.ts";
import { ApiError, handle, isArray, isString, maxItems, maxLength, oneOf, required, validate } from "../../shared/response.ts";
import { batchView } from "../../shared/views.ts";
import { SAMPLE_ROWS, SAMPLE_SOURCE_NAME } from "./fixtures.ts";

// Staff-only. Imports shopper questions for the caller's retailer.
//   { mode: "sample", operation_id }                        server-owned synthetic fixtures
//   { mode: "csv", rows: [...], source_name?, operation_id } parsed CSV rows
// Valid rows are kept on partial success. Duplicates are matched only on
// (retailer, source, source_record_id), never on wording. Retrying with the same
// operation_id returns the same batch without importing again.
// Optional columns contact + contact_consent: the contact is stored (in
// ShopperContact, never on the Question, never returned) only with consent.
const MAX_ROWS = 500;
const LIMITS = { product_key: 100, variant_key: 100, source: 60, source_record_id: 200, shopper_ref: 200, source_url: 2000, question_text: 2000, contact: 200 };
// contact_consent: true, "true", "yes", "y" or "1" (case ignored). Anything else means no consent.
const consented = (v) => v === true || v === 1 || (typeof v === "string" && ["true", "yes", "y", "1"].includes(v.trim().toLowerCase()));
const DEFAULT_SOURCE = "csv";

// CSV parsers may hand numbers for ids; anything else that is not text is an error (null).
const text = (value) =>
  typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : value === undefined || value === null ? "" : null;

// Checks one raw row. Returns { row } with normalized fields, or { errors: [{ field, message }] }.
function checkRow(raw, productsByKey) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { errors: [{ field: null, message: "Row must be an object with named columns." }] };
  }
  const errors = [];
  const value = {};
  for (const field of Object.keys(LIMITS)) {
    const v = text(raw[field]);
    if (v === null) errors.push({ field, message: `${field} must be text` });
    else if (v.length > LIMITS[field]) errors.push({ field, message: `${field} must be at most ${LIMITS[field]} characters` });
    else value[field] = v;
  }
  if (errors.length > 0) return { errors };

  if (value.product_key === "") errors.push({ field: "product_key", message: "product_key is required" });
  if (value.question_text === "") errors.push({ field: "question_text", message: "question_text is required" });

  let asked_at = null;
  const askedRaw = text(raw.asked_at);
  if (askedRaw) {
    const parsed = Date.parse(askedRaw);
    if (Number.isNaN(parsed)) errors.push({ field: "asked_at", message: "asked_at must be a date, e.g. 2026-11-02 or 2026-11-02T14:05:00Z" });
    else asked_at = new Date(parsed).toISOString();
  }
  if (value.source_url && !/^https?:\/\/\S+$/i.test(value.source_url)) {
    errors.push({ field: "source_url", message: "source_url must be an http(s) link" });
  }
  // A row without source_record_id is accepted but can never be deduplicated.

  let product = null;
  if (value.product_key !== "") {
    const variants = productsByKey.get(value.product_key);
    if (variants === undefined) {
      errors.push({ field: "product_key", message: `Unknown product "${value.product_key}" for this retailer.` });
    } else if (value.variant_key === "") {
      if (variants.length === 1) product = variants[0];
      else errors.push({ field: "variant_key", message: `variant_key is needed: ${value.product_key} has ${variants.length} variants (${variants.map((p) => p.variant_key).join(", ")}).` });
    } else {
      product = variants.find((p) => p.variant_key === value.variant_key) ?? null;
      if (product === null) {
        errors.push({ field: "variant_key", message: `Unknown variant "${value.variant_key}" for ${value.product_key}.` });
      }
    }
  }

  if (errors.length > 0) return { errors };
  return {
    row: {
      product,
      source: value.source || DEFAULT_SOURCE,
      source_record_id: value.source_record_id || null,
      shopper_ref_raw: value.shopper_ref || null,
      asked_at,
      source_url: value.source_url || null,
      question_text: value.question_text,
      // Kept only with consent, and never on the Question itself.
      contact: value.contact && consented(raw.contact_consent) ? value.contact : null,
    },
  };
}

export default handle(async ({ req, input }) => {
  const caller = await getCaller(req);
  const retailer_id = requireStaffRetailer(caller);

  validate(input, {
    mode: [required(), oneOf(["sample", "csv"])],
    source_name: [isString(), maxLength(100)],
    rows: [isArray(), maxItems(MAX_ROWS)],
    operation_id: [required(), isString(), maxLength(100)],
  });
  if (input.mode === "csv" && (!Array.isArray(input.rows) || input.rows.length === 0)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", {
      field_errors: [{ field: "rows", message: "rows is required for a csv import and must not be empty" }],
    });
  }

  return withOperation(caller, { function_name: "import_questions", operation_id: input.operation_id, retailer_id }, async () => {
    const db = caller.base44.asServiceRole.entities;
    const is_demo = input.mode === "sample";
    const rawRows = is_demo ? SAMPLE_ROWS : input.rows;
    const source_name = is_demo ? SAMPLE_SOURCE_NAME : (text(input.source_name) || "CSV import");

    const products = await db.Product.filter({ retailer_id, is_active: true }, "product_key", 1000);
    const productsByKey = new Map();
    for (const p of products) productsByKey.set(p.product_key, [...(productsByKey.get(p.product_key) ?? []), p]);

    // 1. Validate every row (1-based row numbers, as in a spreadsheet after the header).
    const row_errors = [];
    const valid = [];
    rawRows.forEach((raw, index) => {
      const checked = checkRow(raw, productsByKey);
      if (checked.errors) for (const e of checked.errors) row_errors.push({ row: index + 1, field: e.field, message: e.message });
      else valid.push({ ...checked.row, rowNumber: index + 1 });
    });

    // 2. Duplicates: same (source, source_record_id) already stored for this retailer, or earlier in this file.
    const keyOf = (r) => (r.source_record_id ? `${r.source}\u0000${r.source_record_id}` : null);
    const keyed = valid.filter((r) => keyOf(r) !== null);
    const seen = new Set();
    if (keyed.length > 0) {
      const existing = await db.Question.filter(
        { retailer_id, source_record_id: [...new Set(keyed.map((r) => r.source_record_id))] },
        "-created_date",
        5000,
      );
      for (const q of existing) seen.add(`${q.source}\u0000${q.source_record_id}`);
    }
    const accepted = [];
    const duplicate_rows = [];
    for (const r of valid) {
      const key = keyOf(r);
      if (key !== null && seen.has(key)) {
        duplicate_rows.push({ row: r.rowNumber, source: r.source, source_record_id: r.source_record_id });
        continue;
      }
      if (key !== null) seen.add(key);
      accepted.push(r);
    }

    // 3. Store the batch, then its questions (scrubbed text, hashed shopper refs).
    let redactions = 0;
    const batch = await db.ImportBatch.create({
      retailer_id,
      source_name,
      mode: input.mode,
      is_demo,
      accepted_count: accepted.length,
      duplicate_count: duplicate_rows.length,
      rejected_count: new Set(row_errors.map((e) => e.row)).size,
      operation_id: input.operation_id,
    });
    const questions = [];
    for (const r of accepted) {
      const scrubbed = scrubText(r.question_text);
      redactions += scrubbed.removed;
      questions.push({
        retailer_id,
        batch_id: batch.id,
        product_id: r.product.id,
        source: r.source,
        source_record_id: r.source_record_id,
        shopper_ref: await hashShopperRef(retailer_id, r.shopper_ref_raw),
        question_text: scrubbed.text,
        asked_at: r.asked_at,
        source_url: r.source_url,
        is_demo,
      });
    }
    let contacts_saved = 0;
    if (questions.length > 0) {
      const created = await db.Question.bulkCreate(questions);
      const withContact = accepted.map((r, i) => ({ r, q: Array.isArray(created) ? created[i] : null })).filter(({ r, q }) => r.contact && q?.id);
      if (withContact.length > 0) {
        const consent_at = new Date().toISOString();
        await db.ShopperContact.bulkCreate(
          withContact.map(({ r, q }) => ({ retailer_id, question_id: q.id, batch_id: batch.id, contact: r.contact, consent_at, source: r.source })),
        );
        contacts_saved = withContact.length;
      }
    }

    const per_product = {};
    for (const r of accepted) per_product[r.product.id] = (per_product[r.product.id] ?? 0) + 1;

    return {
      batch: batchView(batch),
      accepted_count: batch.accepted_count,
      duplicate_count: batch.duplicate_count,
      rejected_count: batch.rejected_count,
      row_errors,
      duplicate_rows,
      accepted_per_product: per_product,
      redactions,
      contacts_saved,
    };
  });
});
