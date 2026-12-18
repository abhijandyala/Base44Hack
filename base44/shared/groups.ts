// Shared rules for question groups and film tasks.

import { isRecordId } from "./access.ts";
import { ApiError } from "./response.ts";

// Counts always come from the stored, distinct member questions, never from
// whatever drafted the group (Oasis or a fixture).
export function computeGroupCounts(questions) {
  const distinct = new Map(questions.map((q) => [q.id, q]));
  const refs = new Set();
  let unknown = 0;
  for (const q of distinct.values()) {
    if (typeof q.shopper_ref === "string" && q.shopper_ref !== "") refs.add(q.shopper_ref);
    else unknown += 1;
  }
  return { question_count: distinct.size, known_shopper_count: refs.size, unknown_identity_count: unknown };
}

// Group status machine. Keys are actions; values list the statuses each action
// may start from and the status it leads to. approve_task on an already
// approved group is not a transition: it returns the existing task.
export const GROUP_TRANSITIONS = {
  save: { from: ["suggested", "reviewed"], to: "reviewed" },
  reject: { from: ["suggested", "reviewed"], to: "rejected" },
  use_existing_answer: { from: ["suggested", "reviewed"], to: "resolved_existing" },
  approve_task: { from: ["suggested", "reviewed"], to: "task_approved" },
};

export function assertTransition(group, action) {
  const rule = GROUP_TRANSITIONS[action];
  if (!rule.from.includes(group.status)) {
    throw new ApiError(
      "invalid_state",
      `This group is ${group.status.replace("_", " ")}, so it can't be ${{ save: "edited", reject: "rejected", use_existing_answer: "marked as already answered", approve_task: "approved" }[action]}.`,
    );
  }
  return rule.to;
}

// A record of the caller's retailer by id, or not_found. Another retailer's id
// gets the same answer as a missing one.
// A malformed id can't exist (and the entity API throws on it), so it is not_found too.
export async function loadOwned(caller, entity, id) {
  const [record] = isRecordId(id) ? await caller.base44.asServiceRole.entities[entity].filter({ id }) : [];
  if (record === undefined || !caller.retailer_ids.includes(record.retailer_id)) {
    throw new ApiError("not_found", `That ${entity === "QuestionGroup" ? "group" : entity === "FilmTask" ? "task" : "record"} does not exist.`);
  }
  return record;
}

const byCreation = (a, b) =>
  String(a.created_date).localeCompare(String(b.created_date)) || String(a.id).localeCompare(String(b.id));

// The group's one task: the earliest created. Extra tasks from a race between
// two approvals are deleted (they are brand new, so nothing references them).
export async function settleSingleTask(db, group_id) {
  const [winner, ...extra] = (await db.FilmTask.filter({ group_id }, "created_date", 50)).sort(byCreation);
  for (const task of extra) {
    // A parallel approval may already have deleted it: that is the outcome we want.
    await db.FilmTask.delete(task.id).catch(() => {});
  }
  return { task: winner ?? null, removed: extra.length };
}
