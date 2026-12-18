// Plain, branded email and inbox text for each notification event.
// A template returns { title, body, link, subject, heading, paragraph, cta }:
//   title / body / link  → the in-app inbox row
//   subject / heading / paragraph / cta → the email
// Events without a template here take title, body and link from notify()'s input.
// `unsubscribe` (a link label) marks the optional digest emails, discovery_ready and
// posting_match: notify() adds a signed-out unsubscribe link to them (email-prefs.ts).

const BLUE = "#1269C1";
const INK = "#0A0A0A";

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const firstName = (name) => String(name ?? "").trim().split(/\s+/)[0] || "there";
const job = (data) => `/creator/marketplace/${data.posting_id}`;
const money = (cents) => {
  const n = Number(cents ?? 0) / 100;
  return `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
};
const DAY = 86_400_000;
const whenLeft = (iso, now = Date.now()) => {
  const days = Math.max(1, Math.round((Date.parse(iso) - Number(now ?? Date.now())) / DAY));
  return days === 1 ? "tomorrow" : `in ${days} days`;
};
const dateText = (iso) => new Date(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

// money_alert, per kind: a title when Railway sends none, a body when it sends no lines,
// and the closing line that says what it is and where to look.
const MONEY_ALERT_PLAIN = {
  money_check: {
    title: "Money check: something doesn't match",
    body: "The nightly money check found something that doesn't add up.",
    footer: (d) => `Money check ${d.check_id}${d.mode ? ` (${d.mode})` : ""}. What to do: docs/build/money-runbook.md.`,
  },
  stripe_refund_unexpected: {
    title: "Stripe refunded money Creatory didn't send",
    body: "A refund showed up at Stripe that Creatory didn't start. The wallet still counts that money.",
    footer: (d) => `Stripe alert ${d.check_id}. Nothing moved in the ledger. What to do: docs/build/money-runbook.md, refunds and disputes.`,
  },
  stripe_dispute: {
    title: "A card payment is disputed at Stripe",
    body: "A brand's card payment is disputed at Stripe. Nothing moved in the ledger.",
    footer: (d) => `Stripe alert ${d.check_id}. Nothing moved in the ledger. What to do: docs/build/money-runbook.md, refunds and disputes.`,
  },
};

// ops_alert, per kind: a title when Railway sends none, and a body when it sends no lines.
const OPS_ALERT_PLAIN = {
  timer_failed: { title: "A timer failed", body: "A timer on Railway failed after its retries, so what it was meant to do didn't happen." },
  discovery_failed: { title: "Question discovery couldn't be delivered", body: "Railway found questions for a brand but couldn't hand them to Base44 after its retries." },
  check_result_failed: { title: "A check result couldn't be delivered", body: "Railway finished an ownership or video check but couldn't hand the result to Base44 after its retries." },
  money_check_missed: { title: "The money check didn't run", body: "The nightly money check was due and didn't run." },
  railway_error: { title: "Railway answered with an error", body: "A request to Railway failed with an unexpected error." },
  loop_stalled: { title: "Railway's background loop stopped", body: "Railway's 15-second loop crashed or stopped finishing its passes." },
  peer_down: { title: "A Creatory site or server is down", body: "A Creatory site or Railway server didn't answer twice in a row." },
  base44_function_error: { title: "A Base44 function keeps failing", body: "A Base44 function failed with an unexpected error." },
  other: { title: "Something failed on Creatory", body: "Something on Creatory failed and needs a look." },
};

export const TEMPLATES = {
  // data: { side: "brand" | "creator", name?, brand_name? }
  welcome: (data) =>
    data.side === "brand"
      ? {
          title: `${data.brand_name ?? "Your brand"} is on Creatory`,
          body: "Next: add a product and post the question shoppers ask most.",
          link: "/brand",
          subject: `Welcome to Creatory, ${firstName(data.name)}`,
          heading: `${data.brand_name ?? "Your brand"} is set up.`,
          paragraph: "Add a product, pick the question shoppers ask most, and real owners will film the answer. You only pay for the videos you approve.",
          cta: { label: "Open your dashboard", path: "/brand" },
        }
      : {
          title: "Your creator profile is live",
          body: "Next: tell us what you own so matching jobs find you.",
          link: "/creator",
          subject: `Welcome to Creatory, ${firstName(data.name)}`,
          heading: "Make money from things you already own.",
          paragraph: "Brands pay owners for short phone videos that answer their shoppers' questions. Tell us what you own and we'll show you jobs you qualify for.",
          cta: { label: "Find a job", path: "/creator" },
        },

  // data: { brand_name, inviter_name?, role, accept_path }
  brand_invite: (data) => ({
    title: `Join ${data.brand_name} on Creatory`,
    body: `${data.inviter_name ?? "A teammate"} invited you as ${data.role === "admin" ? "an admin" : "a member"}.`,
    link: data.accept_path,
    subject: `${data.inviter_name ?? "A teammate"} invited you to ${data.brand_name} on Creatory`,
    heading: `Join ${data.brand_name} on Creatory.`,
    paragraph: `${data.inviter_name ?? "A teammate"} invited you to help run ${data.brand_name}'s video answers as ${data.role === "admin" ? "an admin" : "a member"}. The invite works for 7 days.`,
    cta: { label: "Accept the invite", path: data.accept_path },
  }),

  // data: { brand_name, product_title, question_text, price_cents, posting_id }
  // data: { item_label }
  // data: { posting_id, question }
  submission_received: (data) => ({
    title: "Your video passed the check",
    body: `It's with the brand now: "${data.question}".`,
    link: `/creator/marketplace/${data.posting_id}`,
    subject: "Your video is with the brand",
    heading: "Your video passed the check.",
    paragraph: `The brand can now pick it. We'll tell you when they decide on "${data.question}".`,
    cta: { label: "See your job", path: `/creator/marketplace/${data.posting_id}` },
  }),
  // data: { posting_id, question, problems: [plain sentences] }
  submission_failed_check: (data) => ({
    title: "Your video needs another take",
    body: (data.problems ?? []).join(" ") || "Something in the video didn't pass.",
    link: `/creator/marketplace/${data.posting_id}`,
    subject: "Your video needs another take",
    heading: "Your video didn't pass the check.",
    paragraph: `${(data.problems ?? []).join(" ") || "Something in the video didn't pass."} Your spot is saved, and trying again doesn't use your one change request.`,
    cta: { label: "Try again", path: `/creator/marketplace/${data.posting_id}` },
  }),
  // data: { posting_id, submission_id, question, creator_name, human_needed }
  submission_ready: (data) => ({
    title: `${data.creator_name} answered "${data.question}"`,
    body: data.human_needed ? "Ready to pick. Some checks need your eye." : "It passed the checks and is ready to pick.",
    link: data.submission_id ? `/brand/videos/${data.submission_id}` : `/brand/postings/${data.posting_id}`,
    subject: `New video: "${data.question}"`,
    heading: `${data.creator_name} sent a video.`,
    paragraph: data.human_needed
      ? `It's ready to pick for "${data.question}". Our automatic checks didn't cover everything, so watch it before you pick.`
      : `It passed our checks and is ready to pick for "${data.question}".`,
    cta: { label: "Watch it", path: data.submission_id ? `/brand/videos/${data.submission_id}` : `/brand/postings/${data.posting_id}` },
  }),
  // data: { posting_id, question, brand_name, brief_item, note }
  changes_requested: (data) => ({
    title: `${data.brand_name ?? "The brand"} asked for one change`,
    body: `${data.brief_item}: ${data.note}`,
    link: job(data),
    subject: `One change and your video is done`,
    heading: `${data.brand_name ?? "The brand"} asked for one change.`,
    paragraph: `On "${data.question}", they'd like this fixed: ${data.brief_item}. "${data.note}" Film it again and send it from the job page. Your spot is saved.`,
    cta: { label: "Make the change", path: job(data) },
  }),
  // data: { posting_id, question, brand_name, price_cents }
  submission_approved: (data) => ({
    title: `${data.brand_name ?? "The brand"} approved your video`,
    body: `You earned ${money(data.price_cents)} for "${data.question}".`,
    link: job(data),
    subject: `You earned ${money(data.price_cents)}`,
    heading: `Approved. You earned ${money(data.price_cents)}.`,
    paragraph: `${data.brand_name ?? "The brand"} picked your answer to "${data.question}". Shoppers will see it on their product page.`,
    cta: { label: "See your job", path: job(data) },
  }),
  // To a shopper who asked in the widget. data: { answer_id, question, brand_name, product_title? }
  question_answered: (data) => ({
    title: "An owner answered your question",
    body: `"${data.question}"`,
    link: `/answers/${data.answer_id}`,
    subject: `An owner answered: ${String(data.question ?? "").slice(0, 80)}`,
    heading: "An owner answered your question.",
    paragraph: `You asked ${data.brand_name ?? "the brand"}${data.product_title ? ` about the ${data.product_title}` : ""}: "${data.question}" Someone who owns it filmed the answer. You asked for this one email; we don't keep your address after sending it.`,
    cta: { label: "Watch the answer", path: `/answers/${data.answer_id}` },
  }),
  // data: { posting_id, question, brand_name, reason, note? }
  submission_declined: (data) => ({
    title: `${data.brand_name ?? "The brand"} didn't approve your video`,
    body: `${data.reason}.${data.note ? ` ${data.note}` : ""}`,
    link: job(data),
    subject: `About your video for ${data.brand_name ?? "the brand"}`,
    heading: "This one wasn't approved.",
    paragraph: `${data.brand_name ?? "The brand"} didn't approve your answer to "${data.question}". Their reason: ${String(data.reason ?? "").toLowerCase()}.${data.note ? ` "${data.note}"` : ""} There are more jobs for things you own.`,
    cta: { label: "Find another job", path: "/creator/marketplace" },
  }),
  // data: { posting_id, question, brand_name, because: "posting_complete" | "picking_closed" }
  submission_not_picked: (data) => ({
    title: "Your video wasn't picked this time",
    body: data.because === "picking_closed" ? "The brand's picking window closed." : `"${data.question}" has all its answers now.`,
    link: "/creator/marketplace",
    subject: "Your video wasn't picked this time",
    heading: "Not picked this time.",
    paragraph:
      data.because === "picking_closed"
        ? `${data.brand_name ?? "The brand"} closed "${data.question}" without picking your video. That's about timing, not you. Your spot is free for other jobs.`
        : `${data.brand_name ?? "The brand"} already has every answer it wanted for "${data.question}". Your spot is free for other jobs.`,
    cta: { label: "Find another job", path: "/creator/marketplace" },
  }),
  // data: { posting_id, question, ready, closes_at, started? }
  picking_reminder: (data) => {
    const when = whenLeft(data.closes_at, data.now);
    const ready = Number(data.ready ?? 0);
    const videos = `${ready} ${ready === 1 ? "video is" : "videos are"}`;
    return data.started
      ? {
          title: "Time to pick your answers",
          body: ready ? `${videos} ready. Picking closes ${when}.` : `Videos are still being checked. Picking closes ${when}.`,
          link: `/brand/postings/${data.posting_id}`,
          subject: `Pick your answers for "${data.question}"`,
          heading: "Time to pick your answers.",
          paragraph: `"${data.question}" stopped taking videos. ${ready ? `${videos} ready to pick.` : "Videos are still being checked."} You have until ${dateText(data.closes_at)}; anything not picked by then won't be used.`,
          cta: { label: "Pick answers", path: `/brand/postings/${data.posting_id}` },
        }
      : {
          title: `Picking closes ${when}`,
          body: `${videos} waiting on "${data.question}".`,
          link: `/brand/postings/${data.posting_id}`,
          subject: `Picking closes ${when}: "${data.question}"`,
          heading: `Picking closes ${when}.`,
          paragraph: `${videos} waiting on "${data.question}". Anything you don't pick by ${dateText(data.closes_at)} won't be used.`,
          cta: { label: "Pick answers", path: `/brand/postings/${data.posting_id}` },
        };
  },
  // data: { conversation_id, from_name, preview, to_side: "brand" | "creator" }
  new_message: (data) => {
    const path = `/${data.to_side === "brand" ? "brand" : "creator"}/messages?conversation=${data.conversation_id}`;
    return {
      title: `${data.from_name} sent you a message`,
      body: data.preview,
      link: path,
      subject: `New message from ${data.from_name}`,
      heading: `${data.from_name} sent you a message.`,
      paragraph: `"${data.preview}"`,
      cta: { label: "Reply", path },
    };
  },
  ownership_verified: (data) => ({
    title: `Your ${data.item_label} is verified`,
    body: "Brands see the check mark when you apply.",
    link: "/creator/stuff",
    subject: `Your ${data.item_label} is verified`,
    heading: "Ownership verified.",
    paragraph: `We checked your photo of the ${data.item_label}. Brands now see it as verified when you apply to their jobs.`,
    cta: { label: "See My stuff", path: "/creator/stuff" },
  }),
  // data: { item_label, reason }
  ownership_rejected: (data) => ({
    title: `We couldn't verify your ${data.item_label}`,
    body: data.reason ? `${data.reason} You can try again with a new photo.` : "You can try again with a new photo.",
    link: "/creator/stuff",
    subject: `Try another photo of your ${data.item_label}`,
    heading: "We couldn't verify that photo.",
    paragraph: `${data.reason ? data.reason + " " : ""}Take a new photo with the code written on paper next to your ${data.item_label}.`,
    cta: { label: "Try again", path: "/creator/stuff" },
  }),
  // To a brand's owners and admins. data: { amount_cents, available_cents }
  topup_received: (data) => ({
    title: `${money(data.amount_cents)} added to your wallet`,
    body: `Your wallet now has ${money(data.available_cents)} available.`,
    link: "/brand/wallet",
    subject: `${money(data.amount_cents)} added to your Creatory wallet`,
    heading: `${money(data.amount_cents)} is in your wallet.`,
    paragraph: `You have ${money(data.available_cents)} available for new postings.`,
    cta: { label: "See your wallet", path: "/brand/wallet" },
  }),
  // To a creator: at the first paid approval (data: { price_cents, first: true }) or when a
  // Friday payout skipped money waiting for them (data: { available_cents }).
  payout_setup_needed: (data) => ({
    title: "Set up payouts to get paid",
    body: data.first
      ? `Your ${money(data.price_cents)} is clearing. Add where to send it so it reaches you on payday.`
      : `${money(data.available_cents)} is waiting for you. Add where to send it.`,
    link: "/creator?payouts=setup",
    subject: data.first ? "Set up payouts for your first earnings" : `${money(data.available_cents)} is waiting for you`,
    heading: data.first ? "Where should we send your money?" : `${money(data.available_cents)} is waiting for you.`,
    paragraph: "It takes a few minutes with Stripe. Payouts go out every Friday.",
    cta: { label: "Set up payouts", path: "/creator?payouts=setup" },
  }),
  // To a creator when a payout leaves. data: { amount_cents, payout_id }
  payout_sent: (data) => ({
    title: `${money(data.amount_cents)} is on its way`,
    body: "It usually reaches your bank in 1 to 2 business days.",
    link: "/creator",
    subject: `${money(data.amount_cents)} is on its way to you`,
    heading: `${money(data.amount_cents)} is on its way.`,
    paragraph: "It usually reaches your bank in 1 to 2 business days.",
    cta: { label: "See your earnings", path: "/creator" },
  }),
  // To a creator when their bank turned a payout back. data: { amount_cents, payout_id }
  payout_failed: (data) => ({
    title: `Your ${money(data.amount_cents)} payout didn't go through`,
    body: "Check your bank details. The money is safe and goes out again next Friday.",
    link: "/creator?payouts=setup",
    subject: "Your Creatory payout didn't go through",
    heading: `Your ${money(data.amount_cents)} payout bounced back.`,
    paragraph: "The money is safe with us. Check your bank details and it goes out again next Friday.",
    cta: { label: "Check bank details", path: "/creator?payouts=setup" },
  }),
  // To a brand's owners and admins when the wallet can't cover 2 more videos. data: { available_cents, video_cents }
  wallet_low: (data) => ({
    title: "Your wallet is running low",
    body: `${money(data.available_cents)} left: not enough for 2 more ${money(data.video_cents)} videos.`,
    link: "/brand/wallet",
    subject: "Your Creatory wallet is running low",
    heading: "Add money to keep posting.",
    paragraph: `Your wallet has ${money(data.available_cents)} left, less than 2 more videos at ${money(data.video_cents)}. Money already set aside for live postings is safe.`,
    cta: { label: "Add money", path: "/brand/wallet" },
  }),
  // To a brand's owners and admins when a search found new shopper questions, at most once a day. data: { count, brand_name }
  discovery_ready: (data) => ({
    title: `${data.count} new shopper ${data.count === 1 ? "question" : "questions"} found`,
    body: "Check them and post the ones worth a video.",
    link: "/brand/questions",
    subject: `${data.count} new shopper ${data.count === 1 ? "question" : "questions"} for ${data.brand_name || "your brand"}`,
    heading: `Shoppers are asking ${data.count} new ${data.count === 1 ? "question" : "questions"}.`,
    paragraph: "We found them on your site, in your reviews and in what people search for. Verify the ones you want answered, then post a job and let owners film the answer.",
    cta: { label: "See the questions", path: "/brand/questions" },
    unsubscribe: "Stop new-question emails",
  }),
  // To every Creatory admin when the nightly money check finds something (Phase 8 card 6),
  // or Stripe shows a refund Creatory didn't send or a dispute (Phase 10 card 1).
  // data: { kind?: money_check | stripe_refund_unexpected | stripe_dispute, title, lines: string[], check_id, mode }
  money_alert: (data) => {
    const plain = MONEY_ALERT_PLAIN[data.kind] ?? MONEY_ALERT_PLAIN.money_check;
    const title = data.title || plain.title;
    return {
      title,
      body: (data.lines ?? []).slice(0, 3).join(" · ") || plain.body,
      link: "/admin?tab=money",
      subject: `[Creatory] ${title}`,
      heading: title,
      paragraph: `${(data.lines ?? []).join("\n")}\n\n${plain.footer(data)}`,
      cta: { label: "Open the Money tab", path: "/admin?tab=money" },
    };
  },
  // To a creator when a founder takes back a paid video (admin_refund_to_wallet).
  // data: { posting_id, question, brand_name, note }
  submission_reversed: (data) => ({
    title: "Your video was taken down",
    body: `${data.note ? `${data.note} ` : ""}The payment for it went back to ${data.brand_name ?? "the brand"}.`,
    link: job(data),
    subject: "Your Creatory video was taken down",
    heading: "We took your video down.",
    paragraph: `Creatory removed your answer to "${data.question}" and gave the payment back to ${data.brand_name ?? "the brand"}, so it won't be paid out.${data.note ? ` Why: ${data.note}` : ""}`,
    cta: { label: "See your job", path: job(data) },
  }),
  // In-app only, to a brand's owners and admins when a founder refunds a video to the
  // wallet. data: { posting_id, submission_id, question, creator_name, amount_cents }
  video_refunded: (data) => ({
    title: `${money(data.amount_cents)} is back in your wallet`,
    body: `Creatory took down ${data.creator_name ?? "a creator"}'s video for "${data.question}" and refunded it. It's off your pages.`,
    link: "/brand/wallet",
    subject: `${money(data.amount_cents)} is back in your Creatory wallet`,
    heading: `${money(data.amount_cents)} is back in your wallet.`,
    paragraph: `Creatory took down ${data.creator_name ?? "a creator"}'s video for "${data.question}" and refunded it. It's off your pages.`,
    cta: { label: "See your wallet", path: "/brand/wallet" },
  }),
  posting_match: (data) => ({
    title: `${data.brand_name} wants a video of your ${data.product_title}`,
    body: `"${data.question_text}" · $${Math.round((data.price_cents ?? 0) / 100)}`,
    link: `/jobs/${data.posting_id}`,
    subject: `Get paid $${Math.round((data.price_cents ?? 0) / 100)} to film your ${data.product_title}`,
    heading: `${data.brand_name} wants an owner's answer.`,
    paragraph: `You listed the ${data.product_title}. Shoppers keep asking: "${data.question_text}" Film a 20-second answer with yours and get paid $${Math.round((data.price_cents ?? 0) / 100)} if ${data.brand_name} picks it.`,
    cta: { label: "See the job", path: `/jobs/${data.posting_id}` },
    unsubscribe: "Stop job match emails",
  }),
  // To every Creatory admin when something failed for good (Phase 10 card 3, rw_ops_alert).
  // data: { alert_key, kind, title, lines: string[], severity: critical | warning, link }
  // (Railway puts the previous window's count in `lines`; there is no count field.)
  ops_alert: (data) => {
    const plain = OPS_ALERT_PLAIN[data.kind] ?? OPS_ALERT_PLAIN.other;
    const title = data.title || plain.title;
    const lines = (data.lines ?? []).filter(Boolean);
    const link = typeof data.link === "string" && /^\/(?![/\\])/.test(data.link) ? data.link : "/admin";
    return {
      title,
      body: lines.slice(0, 3).join(" · ") || plain.body,
      link,
      subject: `[Creatory]${data.severity === "critical" ? " Urgent:" : ""} ${title}`,
      heading: title,
      paragraph: `${lines.length ? `${lines.join("\n")}\n\n` : `${plain.body}\n\n`}What to do: docs/build/operations.md, under ${data.kind || "alerts"}.`,
      cta: { label: "Open the admin page", path: link },
    };
  },
};

// Builds the email HTML and plain text. All values are escaped. `unsubscribe` ({ href, label },
// an absolute link) adds the footer link the digest emails carry.
export function renderEmail({ subject, heading, paragraph, cta }, appUrl, { unsubscribe = null } = {}) {
  const href = cta ? new URL(cta.path, appUrl).toString() : null;
  const button = href
    ? `<tr><td style="padding:8px 0 0"><a href="${escapeHtml(href)}" style="display:inline-block;background:${BLUE};color:#ffffff;font-weight:600;font-size:16px;line-height:1;padding:16px 24px;border-radius:999px;text-decoration:none">${escapeHtml(cta.label)}</a></td></tr>`
    : "";
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;background:#F5F7FB;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:${INK}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F7FB;padding:32px 16px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;padding:32px">
<tr><td style="font-size:20px;font-weight:700;color:${BLUE};padding-bottom:24px">Creatory</td></tr>
<tr><td style="font-size:26px;font-weight:600;line-height:1.2;padding-bottom:16px">${escapeHtml(heading)}</td></tr>
<tr><td style="font-size:17px;line-height:1.55;color:#3A3F4A;padding-bottom:24px">${escapeHtml(paragraph)}</td></tr>
${button}
${unsubscribe ? `<tr><td style="padding-top:32px;font-size:15px;line-height:1.5;color:#3A3F4A">You can turn these emails off any time: <a href="${escapeHtml(unsubscribe.href)}" style="color:${BLUE}">${escapeHtml(unsubscribe.label)}</a>.</td></tr>` : ""}
</table></td></tr></table></body></html>`;
  const text = [heading, "", paragraph, ...(href ? ["", `${cta.label}: ${href}`] : []), "", "Creatory", ...(unsubscribe ? ["", `${unsubscribe.label}: ${unsubscribe.href}`] : [])].join("\n");
  return { subject, html, text };
}
