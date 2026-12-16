// Shared response contract for every Product Proof backend function.
//
// Success: 200 { data }.
// Failure: { code, message, reason?, field_errors?, row_errors? } with a fixed status per code.
//   reason:       a short machine word the UI can show a specific message for
//                 (e.g. invalid_state + "posting_full"; see docs/build/api-contract.md §0)
//   field_errors: [{ field, message }]
//   row_errors:   [{ row, field?, message }]   (row is 1-based, for CSV imports)
//
// Import from a function with: import { handle, ok, fail, ApiError, validate } from "../../shared/response.ts";

export const STATUS_BY_CODE = {
  unauthorized: 401, // not signed in, or a bad signature
  forbidden: 403, // signed in but not allowed
  not_found: 404, // doesn't exist, or the caller can't see it (never say which)
  invalid_input: 400,
  invalid_state: 409,
  rate_limited: 429,
  temporary_failure: 503,
};

// Throw this from anywhere inside a handle()d function to answer with a contract error.
export class ApiError extends Error {
  code;
  extras;
  isApiError = true;

  constructor(code, message, extras = {}) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.extras = extras;
  }
}

export const ok = (data) => Response.json({ data }, { status: 200 });

export function fail(code, message, extras = {}) {
  // An unknown code is a bug on our side: answer as a temporary failure rather than invent a status.
  const known = Object.hasOwn(STATUS_BY_CODE, code);
  const body = {
    code: known ? code : "temporary_failure",
    message: known ? message : "Something went wrong. Try again.",
  };
  if (known && typeof extras.reason === "string" && extras.reason !== "") {
    body.reason = extras.reason;
  }
  if (Array.isArray(extras.field_errors) && extras.field_errors.length > 0) {
    body.field_errors = extras.field_errors;
  }
  if (Array.isArray(extras.row_errors) && extras.row_errors.length > 0) {
    body.row_errors = extras.row_errors;
  }
  const headers = {};
  if (code === "rate_limited" && Number.isInteger(extras.retry_after_seconds) && extras.retry_after_seconds > 0) {
    headers["retry-after"] = String(extras.retry_after_seconds);
  }
  return Response.json(body, { status: known ? STATUS_BY_CODE[code] : 503, headers });
}

// Wraps a function's work. `fn({ req, input })` returns the success data (or a Response),
// or throws ApiError. Bodies are parsed as a JSON object; `{ parseJson: false }` leaves
// the body unread for multipart uploads (the handler reads req.formData() itself).
export function handle(fn, options = {}) {
  const parseJson = options.parseJson !== false;

  return async (req) => {
    try {
      let input = {};
      if (parseJson) {
        const text = await req.text();
        if (text.trim() !== "") {
          try {
            input = JSON.parse(text);
          } catch {
            return fail("invalid_input", "The request body must be valid JSON.");
          }
        }
        if (input === null || typeof input !== "object" || Array.isArray(input)) {
          return fail("invalid_input", "The request body must be a JSON object.");
        }
      }

      const result = await fn({ req, input });
      return result instanceof Response ? result : ok(result ?? null);
    } catch (error) {
      if (error?.isApiError) {
        return fail(error.code, error.message, error.extras);
      }
      // Internals go to the function logs only (`base44 logs`), never to the caller.
      console.error("unhandled error", error?.name, error?.message, error?.stack);
      return fail("temporary_failure", "Something went wrong. Try again.");
    }
  };
}

// ---- Input validation -------------------------------------------------------
// Each check returns null when the value passes, or the reason it does not.
// Checks other than required() let an absent value pass, so optional fields
// list only the checks that apply when the field is present.

const isAbsent = (value) =>
  value === undefined || value === null || (typeof value === "string" && value.trim() === "");

export const required = () => (value) => (isAbsent(value) ? "is required" : null);

export const isString = () => (value) =>
  value === undefined || value === null || typeof value === "string" ? null : "must be text";

export const maxLength = (max) => (value) =>
  typeof value === "string" && value.length > max ? `must be at most ${max} characters` : null;

export const oneOf = (allowed) => (value) =>
  value === undefined || value === null || allowed.includes(value)
    ? null
    : `must be one of: ${allowed.join(", ")}`;

export const isArray = () => (value) =>
  value === undefined || value === null || Array.isArray(value) ? null : "must be a list";

export const maxItems = (max) => (value) =>
  Array.isArray(value) && value.length > max ? `must have at most ${max} items` : null;

export const isBoolean = () => (value) =>
  value === undefined || value === null || typeof value === "boolean" ? null : "must be true or false";

// schema: { field: [check, ...] }. Reports the first failing check per field and
// throws invalid_input with every field's error at once. Returns the input.
export function validate(input, schema) {
  const field_errors = [];
  for (const [field, checks] of Object.entries(schema)) {
    for (const check of checks) {
      const reason = check(input?.[field]);
      if (reason !== null) {
        field_errors.push({ field, message: `${field} ${reason}` });
        break;
      }
    }
  }
  if (field_errors.length > 0) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors });
  }
  return input;
}
