// What the picking-window timers do when they fire (Phase 6 card 4). Each re-reads the
// posting and does nothing unless it's still in the state the timer was set for.
//   posting_deadline: open, full or paused past its deadline → picking for 7 days when any
//     video is ready or still on its way, otherwise closed.
//   picking_reminder: tells the brand's team how many videos wait; re-arms for the 1-day one.
//   picking_close: anything not picked becomes not_picked; the posting is completed when it
//     got at least one answer, otherwise closed. (Phase 8 releases the unused money here.)
import { getById } from "../access.ts";
import { PICKING_DAYS } from "./postings.ts";
import { nextReminderAt, syncPostingTimers } from "./posting-timers.ts";
import { retireLeftovers } from "./review.ts";

const DAY = 86_400_000;
const STILL_COMING = ["ready", "processing", "checking", "changes_requested"];
const key = (kind, id) => `${kind}:${id}`;

async function members(db, brand_id) {
  return (await db.BrandMember.filter({ brand_id, status: "active" }, "-created_date", 50)).filter((m) => m.user_id);
}

async function tellTeam(db, notify, posting, n) {
  for (const m of await members(db, posting.brand_id)) {
    await notify({ user_id: m.user_id, event: "picking_reminder", link: `/brand/postings/${posting.id}`, data: { posting_id: posting.id }, ...n }).catch((e) =>
      console.warn("picking notify failed", posting.id, e?.message),
    );
  }
}

const whenText = (at, now) => {
  const days = Math.max(1, Math.round((Date.parse(at) - now) / DAY));
  return days === 1 ? "tomorrow" : `in ${days} days`;
};

async function questionBack(db, posting) {
  const q = posting.question_id ? await getById(db.BrandQuestion, posting.question_id) : null;
  if (q?.status === "posted") await db.BrandQuestion.update(q.id, { status: "verified" });
}

export async function postingDeadline({ db, railway, notify, ref_id, now }) {
  const p = await getById(db.Posting, ref_id);
  if (!p) return { ok: true, ignored: "gone" };
  if (!["open", "full", "paused"].includes(p.status)) return { ok: true, ignored: p.status };
  const due = Date.parse(p.deadline_at ?? "");
  // The deadline moved later: fire again then.
  if (Number.isFinite(due) && due > now.getTime() + 1000) return { ok: true, next: { key: key("posting_deadline", p.id), fire_at: p.deadline_at } };

  const subs = await db.Submission.filter({ posting_id: p.id }, "-created_date", 1000);
  const waiting = subs.filter((s) => STILL_COMING.includes(s.status));
  const at = now.toISOString();
  const patch = waiting.length
    ? { status: "picking", picking_closes_at: new Date(now.getTime() + PICKING_DAYS * DAY).toISOString(), closed_at: at }
    : { status: "closed", closed_at: at };
  await db.Posting.update(p.id, patch);
  await db.AuditLog.create({ actor_user_id: "system", action: "posting.deadline", target_kind: "posting", target_id: p.id, before: { status: p.status }, after: patch });
  const next = { ...p, ...patch };
  await syncPostingTimers(railway, next, now.getTime(), { firing: "posting_deadline" });
  if (patch.status === "closed") {
    await questionBack(db, p);
  } else {
    const ready = waiting.filter((s) => s.status === "ready").length;
    await tellTeam(db, notify, next, {
      title: "Time to pick your answers",
      body: `"${p.question_text ?? "Your posting"}" stopped taking videos. ${ready ? `${ready} ${ready === 1 ? "is" : "are"} ready to pick` : "Videos are still being checked"}; picking closes ${whenText(patch.picking_closes_at, now.getTime())}.`,
    });
  }
  return { ok: true, status: patch.status };
}

export async function pickingReminder({ db, notify, ref_id, now }) {
  const p = await getById(db.Posting, ref_id);
  if (!p) return { ok: true, ignored: "gone" };
  if (p.status !== "picking") return { ok: true, ignored: p.status };
  const ready = (await db.Submission.filter({ posting_id: p.id, status: "ready" }, "-created_date", 500)).length;
  const left = Math.max(0, (p.answers_wanted ?? 1) - (p.approved_count ?? 0));
  if (ready > 0 && left > 0) {
    await tellTeam(db, notify, p, {
      title: `Picking closes ${whenText(p.picking_closes_at, now.getTime())}`,
      body: `${ready} ${ready === 1 ? "video is" : "videos are"} waiting on "${p.question_text ?? "your posting"}". Anything you don't pick by then won't be used.`,
    });
  }
  const again = nextReminderAt(p.picking_closes_at, now.getTime());
  return again ? { ok: true, reminded: ready > 0, next: { key: key("picking_reminder", p.id), fire_at: again } } : { ok: true, reminded: ready > 0 };
}

export async function pickingClose({ db, railway, notify, ref_id, now }) {
  const p = await getById(db.Posting, ref_id);
  if (!p) return { ok: true, ignored: "gone" };
  if (p.status !== "picking") return { ok: true, ignored: p.status };
  const due = Date.parse(p.picking_closes_at ?? "");
  if (Number.isFinite(due) && due > now.getTime() + 1000) return { ok: true, next: { key: key("picking_close", p.id), fire_at: p.picking_closes_at } };

  const approved = (await db.Submission.filter({ posting_id: p.id, status: "approved" }, "-created_date", 500)).length;
  const patch = { status: approved > 0 ? "completed" : "closed" };
  // Status first, so released spots can't reopen it.
  await db.Posting.update(p.id, patch);
  const done = { ...p, ...patch };
  const notPicked = await retireLeftovers(db, done, { statuses: STILL_COMING, because: "picking_closed", now, deps: { railway, notify } });
  await db.AuditLog.create({ actor_user_id: "system", action: "posting.picking_closed", target_kind: "posting", target_id: p.id, before: { status: "picking" }, after: { ...patch, not_picked: notPicked } });
  if (patch.status === "closed") await questionBack(db, p);
  await syncPostingTimers(railway, done, now.getTime(), { firing: "picking_close" });
  // Phase 8: release this posting's unused reservation here.
  return { ok: true, status: patch.status, not_picked: notPicked };
}
