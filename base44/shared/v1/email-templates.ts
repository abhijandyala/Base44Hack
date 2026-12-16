// Plain, branded email and inbox text for each notification event.
// A template returns { title, body, link, subject, heading, paragraph, cta }:
//   title / body / link  → the in-app inbox row
//   subject / heading / paragraph / cta → the email
// Events without a template here take title, body and link from notify()'s input.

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
  posting_match: (data) => ({
    title: `${data.brand_name} wants a video of your ${data.product_title}`,
    body: `"${data.question_text}" · $${Math.round((data.price_cents ?? 0) / 100)}`,
    link: `/jobs/${data.posting_id}`,
    subject: `Get paid $${Math.round((data.price_cents ?? 0) / 100)} to film your ${data.product_title}`,
    heading: `${data.brand_name} wants an owner's answer.`,
    paragraph: `You listed the ${data.product_title}. Shoppers keep asking: "${data.question_text}" Film a 20-second answer with yours and get paid $${Math.round((data.price_cents ?? 0) / 100)} if ${data.brand_name} picks it.`,
    cta: { label: "See the job", path: `/jobs/${data.posting_id}` },
  }),
};

// Builds the email HTML and plain text. All values are escaped.
export function renderEmail({ subject, heading, paragraph, cta }, appUrl) {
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
</table></td></tr></table></body></html>`;
  const text = [heading, "", paragraph, ...(href ? ["", `${cta.label}: ${href}`] : []), "", "Creatory"].join("\n");
  return { subject, html, text };
}
