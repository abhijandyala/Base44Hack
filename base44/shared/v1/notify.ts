// notify(): the one way the backend tells someone something (contract §2 Phase 2).
// Writes the in-app Notification row and sends the email.
//
//   await notify(caller, { user_id, email, event: "welcome", data: { side: "brand", ... } });
//
// Email goes through Resend when the RESEND_API_KEY slot is filled. While it's blank
// the email is logged instead (links with tokens hidden) and marked "suppressed", so
// every flow works before the Resend account exists. Resend gets 3 tries; after that
// the row says email.status = "failed". A failed email never fails the caller's action.
//
// Optional emails (Phase 10 card 6): discovery_ready and posting_match follow the user's
// email_prefs.digests (on by default). When it's off the in-app row is still written, the
// email is skipped (status "none") and the skip is logged. Those two emails carry an
// unsubscribe link that works signed out (email-prefs.ts). Every other event always emails.
import { integrations } from "../integrations.ts";
import { renderEmail, TEMPLATES } from "./email-templates.ts";
import { emailOptedOut, ensureUnsubscribeKey, makeUnsubscribeToken, OPTIONAL_EMAIL_EVENTS, unsubscribeLinks, unsubscribeSecret } from "./email-prefs.ts";

export const EVENTS = [
  "welcome",
  "brand_invite",
  "submission_received",
  "submission_failed_check",
  "submission_ready",
  "changes_requested",
  "submission_approved",
  "submission_declined",
  "submission_not_picked",
  "picking_reminder",
  "posting_full",
  "new_message",
  "ownership_verified",
  "ownership_rejected",
  "payout_setup_needed",
  "payout_sent",
  "payout_failed",
  "wallet_low",
  "topup_received",
  "question_answered",
  "discovery_ready",
  "posting_match",
  "money_alert",
  "submission_reversed",
  "video_refunded",
  "ops_alert",
];

// The live app's address in emails. When the custom domain comes, change it here: the live
// entry of SITE_BY_APP_ID follows it, so links, the one-click unsubscribe header and the
// hosts appUrlFrom trusts all move together (base44-notify-check asserts this).
export const LIVE_APP_URL = "https://delectable-proof-your-product.base44.app";
// Each app's own site, so staging emails never link to the live app. These are the only
// hosts email links ever point at.
export const SITE_BY_APP_ID = {
  "6b21da7c6f573b9c70fef2b5": "https://creatory-staging-70fef2b5.base44.app",
  "6b1c17f2a584f8128e13c656": LIVE_APP_URL,
};
const OUR_SITES = new Set(Object.values(SITE_BY_APP_ID));
// The app id of one of our sites (for the one-click unsubscribe URL), or null.
export function appIdForUrl(appUrl) {
  try {
    const origin = new URL(appUrl).origin;
    return Object.entries(SITE_BY_APP_ID).find(([, site]) => site === origin)?.[0] ?? null;
  } catch {
    return null;
  }
}
const RESEND_URL = "https://api.resend.com/emails";
const RETRY_DELAYS_MS = [400, 1200];

// The app's own address for email links: the site of the app the request is for (staging
// or live). Origin and Referer are only used when the app id is missing, and only when they
// are one of our own sites: anyone can call a function with any Origin, and these links go
// into other people's emails (with their unsubscribe tokens). Localhost, the Base44 editor
// preview and other base44.app hosts get the app's own site.
export function appUrlFrom(req) {
  const fromPath = /\/apps\/([0-9a-f]{24})\//i.exec(String(req?.url ?? ""))?.[1];
  const appId = req?.headers?.get?.("Base44-App-Id") ?? fromPath ?? "";
  if (SITE_BY_APP_ID[appId]) return SITE_BY_APP_ID[appId];
  for (const header of ["origin", "referer"]) {
    try {
      const origin = new URL(req?.headers?.get?.(header) ?? "").origin;
      if (OUR_SITES.has(origin)) return origin;
    } catch {
      // not a URL
    }
  }
  return LIVE_APP_URL;
}

// Shoppers (email only, no account) appear in logs as "s•••@example.com".
export function maskEmail(email) {
  const [name, domain] = String(email).split("@");
  return domain ? `${name.slice(0, 1)}•••@${domain}` : "•••";
}

export function redactLinks(text) {
  return String(text).replace(/([?&](?:token|code|key)=)[^&\s"'<>]+/gi, "$1[hidden]");
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Sends one email through Resend with up to 3 tries. Returns { status, resend_id?, error? }.
export async function sendViaResend({ apiKey, from, to, subject, html, text, idempotencyKey, headers }, deps = {}) {
  const fetchImpl = deps.fetch ?? fetch;
  const wait = deps.sleep ?? sleep;
  let lastError = "unknown";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetchImpl(RESEND_URL, {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", "idempotency-key": idempotencyKey },
        body: JSON.stringify({ from, to: [to], subject, html, text, ...(headers ? { headers } : {}) }),
      });
      if (res.ok) {
        const body = await res.json().catch(() => ({}));
        return { status: "sent", resend_id: typeof body?.id === "string" ? body.id : undefined };
      }
      lastError = `resend ${res.status}`;
      if (res.status !== 429 && res.status < 500) break; // a bad request won't get better
    } catch (error) {
      lastError = error?.message ?? "network error";
    }
    if (attempt < RETRY_DELAYS_MS.length) await wait(RETRY_DELAYS_MS[attempt]);
  }
  return { status: "failed", error: lastError };
}

/**
 * @param {{ base44: any }} caller  any caller; the write uses the service role
 * @param {{ user_id?: string, email?: string, event: string, data?: object, title?: string, body?: string, link?: string, send_email?: boolean, app_url?: string, is_demo?: boolean }} input
 * @param {{ db?: any, email?: any, fetch?: any, sleep?: any, log?: any, unsubscribeSecret?: string | null }} deps  for tests
 */
export async function notify(caller, input, deps = {}) {
  const { user_id, event, data = {} } = input;
  if (!EVENTS.includes(event)) throw new Error(`notify: unknown event ${event}`);
  if (!user_id && !input.email) throw new Error("notify: needs user_id or email");
  const db = deps.db ?? caller.base44.asServiceRole.entities;
  const emailConfig = deps.email ?? integrations().email();
  const log = deps.log ?? console;

  const template = TEMPLATES[event]?.(data);
  const title = template?.title ?? input.title;
  if (!title) throw new Error(`notify: ${event} has no template, so it needs a title`);
  const body = template?.body ?? input.body ?? "";
  const link = template?.link ?? input.link ?? null;

  // The user row: for the address when none was given, and for the prefs of an optional email.
  const prefKey = OPTIONAL_EMAIL_EVENTS[event] ?? null;
  let user = null;
  if (user_id && (!input.email || prefKey)) {
    [user] = await db.User.filter({ id: user_id });
  }
  const to = input.email ?? user?.email ?? null;
  const wouldEmail = input.send_email !== false && !!to && !input.is_demo;
  const optedOut = wouldEmail && emailOptedOut(user, event);
  const wantsEmail = wouldEmail && !optedOut;

  const row = user_id
    ? await db.Notification.create({
        user_id,
        event,
        title,
        body,
        link,
        data,
        email: { status: wantsEmail ? "queued" : "none" },
        is_demo: !!input.is_demo,
      })
    : null;

  let email = { status: "none" };
  if (optedOut) {
    log.log(`notify: email skipped (user ${user_id} turned off ${prefKey} emails) · ${event}. In-app row ${row?.id ?? "-"} written.`);
  }
  if (wantsEmail) {
    const appUrl = input.app_url ?? LIVE_APP_URL;
    // Optional emails get an unsubscribe link (and the one-click header) when the secret is set.
    let unsubscribe = null;
    let headers = undefined;
    if (prefKey && template?.unsubscribe && user) {
      const secret = deps.unsubscribeSecret === undefined ? unsubscribeSecret() : deps.unsubscribeSecret;
      const key = secret ? await ensureUnsubscribeKey(db, user) : null;
      const token = key ? await makeUnsubscribeToken(key, { secret }) : null;
      if (token) {
        const links = unsubscribeLinks(token, appUrl, appIdForUrl(appUrl));
        unsubscribe = { href: links.page, label: template.unsubscribe };
        if (links.oneClick) headers = { "List-Unsubscribe": `<${links.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
      }
    }
    const rendered = renderEmail(
      template ?? { subject: title, heading: title, paragraph: body, cta: link ? { label: "Open Creatory", path: link } : null },
      appUrl,
      { unsubscribe },
    );
    if (emailConfig.mode === "resend") {
      email = await sendViaResend(
        { apiKey: emailConfig.apiKey, from: emailConfig.from, to, ...rendered, headers, idempotencyKey: `notification-${row?.id ?? crypto.randomUUID()}` },
        deps,
      );
      if (email.status === "failed") log.warn(`notify: email for ${event} failed after 3 tries (${email.error})`);
    } else {
      log.log(`notify: email not sent (RESEND_API_KEY is blank). To ${user_id ? to : maskEmail(to)} · ${rendered.subject}\n${redactLinks(rendered.text)}`);
      email = { status: "suppressed" };
    }
    if (row) {
      await db.Notification.update(row.id, { email: { status: email.status, ...(email.resend_id ? { resend_id: email.resend_id } : {}) } });
    }
  }
  return { notification_id: row?.id ?? null, email_status: email.status, ...(optedOut ? { email_skipped: "opted_out" } : {}) };
}

// Unread count for get_me and mark_notifications_read. Counts the newest 200.
export async function countUnread(db, user_id) {
  const rows = await db.Notification.filter({ user_id }, "-created_date", 200);
  return rows.filter((row) => !row.read_at).length;
}
