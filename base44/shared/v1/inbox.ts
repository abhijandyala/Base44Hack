// The in-app inbox: list_notifications and mark_notifications_read (contract §2 Phase 2).
// Pure functions over the Notification table, so they can be tested with a fake db.
import { ApiError } from "../response.ts";

const MAX_LIMIT = 50;
const SCAN = 200; // unread_only and mark-read look at the newest 200

const toItem = (row) => ({
  id: row.id,
  event: row.event,
  title: row.title,
  body: row.body ?? "",
  link: row.link ?? null,
  read_at: row.read_at ?? null,
  created_date: row.created_date,
});

function readLimit(value) {
  if (value === undefined || value === null) return 20;
  if (!Number.isInteger(value) || value < 1 || value > MAX_LIMIT) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "limit", message: `limit must be a whole number from 1 to ${MAX_LIMIT}` }] });
  }
  return value;
}

function readCursor(value) {
  if (value === undefined || value === null || value === "") return 0;
  const offset = typeof value === "string" && /^\d{1,6}$/.test(value) ? Number(value) : NaN;
  if (!Number.isInteger(offset)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "cursor", message: "cursor isn't valid" }] });
  }
  return offset;
}

export async function listNotifications(db, user_id, input = {}) {
  const limit = readLimit(input.limit);
  const offset = readCursor(input.cursor);
  if (input.unread_only === true) {
    const unread = (await db.Notification.filter({ user_id }, "-created_date", SCAN)).filter((row) => !row.read_at);
    const page = unread.slice(offset, offset + limit);
    return { items: page.map(toItem), next_cursor: offset + limit < unread.length ? String(offset + limit) : null };
  }
  const rows = await db.Notification.filter({ user_id }, "-created_date", limit + 1, offset);
  return { items: rows.slice(0, limit).map(toItem), next_cursor: rows.length > limit ? String(offset + limit) : null };
}

export async function markNotificationsRead(db, user_id, input = {}, now = new Date()) {
  const all = input.all === true;
  const ids = input.ids;
  if (!all) {
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100 || !ids.every((id) => typeof id === "string" && id.length <= 64)) {
      throw new ApiError("invalid_input", "Send ids (1 to 100) or all: true.", { field_errors: [{ field: "ids", message: "ids must be a list of 1 to 100 notification ids" }] });
    }
  }
  const wanted = all ? null : new Set(ids);
  const unread = (await db.Notification.filter({ user_id }, "-created_date", SCAN)).filter((row) => !row.read_at);
  const read_at = now.toISOString();
  let left = 0;
  for (const row of unread) {
    // Only the caller's own rows are ever loaded, so another user's id is ignored.
    if (all || wanted.has(row.id)) await db.Notification.update(row.id, { read_at });
    else left++;
  }
  return { unread: left };
}
