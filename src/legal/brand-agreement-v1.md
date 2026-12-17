# DRAFT FOR LAWYER REVIEW — NOT LEGAL ADVICE — NOT IN FORCE

**Document:** Creatory Brand Agreement
**Version id:** `brand-v1-draft-2026-12`
**Schedule A (Video License):** `app/src/legal/license-v1.md`, version id `v1-draft-2026-12` (included by reference, text unchanged)
**Status:** Draft written from the v1 code for a lawyer to review. It is not in force. Do not rely on it.

How to read this draft:

- `[LAWYER: Q-…]` marks a point that needs a legal decision. The id matches a question in `docs/build/legal-questions.md`, which is the only list of question ids.
- `[FOUNDERS: …]` marks a business fact the founders must fill in.
- "Drafting note" blocks describe what the app does today. They are for the lawyer and must be removed before this is used.

> Drafting note (acceptance as built): this draft is shown at `/legal/brand`, with the Video License under it as Schedule A. A brand owner or admin must accept the current Terms of Service and this agreement, for that brand, before they add money (test top-ups too), publish a Posting, or approve a Video (one at a time or in bulk). Without them the server refuses the action as "terms outdated". The acceptance binds through the person who clicks; each owner or admin accepts for themselves. Each acceptance keeps the user, account email, document, version, role, brand and time, plus an audit-log row. No IP address and no copy of the text is kept. Brand members who are not owners or admins never accept this agreement. The Video License is accepted separately at each approval (section 12). [LAWYER: Q-accept-2] [LAWYER: Q-accept-4] [LAWYER: Q-accept-6]

---

## 1. Who this agreement is between

This agreement is between [FOUNDERS: legal entity name], trading as Creatory ("**Creatory**", "**we**"), at [FOUNDERS: address], and the business that creates a brand on Creatory ("**the Brand**", "**you**"). [LAWYER: Q-company-1]

The person who accepts this agreement confirms they have authority to bind the Brand. [LAWYER: Q-eligibility-3]

This agreement sits under Creatory's Terms of Service. Section 1 of the Terms of Service says which document wins if they conflict. [LAWYER: Q-company-3]

## 2. A few defined words

- **Posting:** a paid job you publish that asks owners of your product one shopper question.
- **Creator:** a Creatory user who films an answer to a Posting.
- **Video:** a video a Creator sends to a Posting.
- **Answer:** an approved Video, as shown publicly.
- **Wallet:** your prepaid Creatory balance.
- **Creatory team:** Creatory's founders, who run the platform and its admin tools.

## 3. Your brand team

- Anyone signed in to Creatory can create a brand. They become its **owner**.
- You can invite people as **admins** or **members**.
- What each role can do:
  - **Owner only:** remove a team member.
  - **Owner or admin:** approve Videos, publish or withdraw Answers, publish, close or cancel Postings, top up the Wallet, connect Shopify or Judge.me, invite members and edit the brand.
  - **Any member:** create and edit draft Postings, decline a Video, request a change, message Creators and download approved files.
- You are responsible for what your team does on Creatory, including downloads and messages. [LAWYER: Q-eligibility-3]
- Someone on your team cannot film for your brand, and their Videos for your brand cannot be approved. [LAWYER: Q-eligibility-5]

## 4. Who can use Creatory as a brand

- Creatory is for brands selling physical products in [FOUNDERS: allowed categories]. Today the app offers apparel, bags and travel, footwear, home decor, beauty and "other". It does not block any category.
- You may not post jobs for [FOUNDERS: confirm list] products with medical or supplement claims, weapons, adult products, alcohol, tobacco or cannabis. [LAWYER: Q-content-1]
- Creatory is offered in the United States. All amounts are in US dollars. The app does not check a brand's country. [LAWYER: Q-eligibility-2]
- The person accepting for the Brand must be at least 18. [LAWYER: Q-eligibility-1]
- Before you can pay by card or bank, the Creatory team must approve your brand for real money. [LAWYER: Q-money-10]

## 5. Postings

- A Posting has one shopper question, one product, a brief, a price per Video, the number of Answers you want (up to 10) and a deadline of 3 to 60 days (14 by default).
- Creatory can draft the brief with AI. **You are responsible for the brief you publish.**
- The brief must ask for things a Creator can objectively do, such as "show the product" or "say how it fits you". It must not ask for a positive opinion, a rating or a flat "yes" or "no". [LAWYER: Q-honest-5]
- A Posting can require that Creators prove they own the item. Proof is a handwritten code photographed next to the item, read by AI or checked by the Creatory team.
- A Posting accepts a limited number of Videos, by default 5 for each Answer wanted.

> Drafting note: the app does not check that a brief is objective; it only checks length.

## 6. Price and fee

- **You choose the price per Video.** It must be at least the minimum shown in the app when you publish, and no more than $1,000. [LAWYER: Q-money-8]
- **Creatory's fee is 5% of the price (rounded to the cent) plus $1, for each approved Video.** You pay the fee on top of the price. The Posting builder shows both lines before you publish.
- **The Creator receives the full price.** Creators pay no Creatory fee.
- You pay only for Videos you approve. Declined, withdrawn and "not picked" Videos cost nothing.
- Card and bank processing fees on top-ups are Creatory's cost. If a top-up is refunded, Stripe keeps its original processing fee. [LAWYER: Q-money-2 — who bears it]
- [LAWYER: Q-money-11 — sales tax or other tax on the fee, and invoices.]

## 7. Wallet, top-ups and reservations

- **Top-ups.** You add money to your Wallet through Stripe Checkout, by card or ACH bank transfer. Each top-up is $50 to $10,000. Money is added only when Stripe confirms the payment. Stripe's terms apply to your payment. [LAWYER: Q-money-1]
- **Reservations.** When you publish a Posting, Creatory reserves the full possible cost from your Wallet: the number of Answers wanted × (price + fee). You cannot publish without enough available balance.
- **When you approve a Video,** the price and fee for that Video move out of the reservation. The price goes to the Creator; the fee goes to Creatory.
- **Unused reservations come back** to your Wallet when the Posting is closed, cancelled or completed, or when its picking window ends.
- **Pilot postings.** Some early pilot Postings are paid by hand outside the Wallet, by separate arrangement.
- The Wallet is a prepaid balance for buying Videos on Creatory. It is not a bank account and earns no interest. [LAWYER: Q-money-1]

## 8. Unused Wallet money

- Money in your Wallet stays there for future Postings. The app sets no expiry date. [LAWYER: Q-money-2]
- **You cannot withdraw it yourself today.** There is no self-serve withdraw or refund button.
- To get unused money back, ask the Creatory team at [FOUNDERS: contact email]. The team can refund to your original card or bank. A refund can't be more than your available balance or more than what is left of your own top-ups, and it is paid back to the newest top-ups first. [LAWYER: Q-money-2]

## 9. Reviewing Videos

Every Video first goes through automatic checks:

- It must play, be 10 to 60 seconds long, be filmed upright, have sound, and not copy an earlier video.
- AI checks look for unsafe content, whether the product is shown, whether the question is answered, and whether the Video looks AI-generated.
- The AI never fails a Video on its own judgment. Anything uncertain goes to a person. **The checks never score sentiment, enthusiasm or quality.** [LAWYER: Q-content-7]

Once a Video is **Ready**, a member of your team can:

1. **Approve it** (owner or admin only). This accepts the Video License in Schedule A and pays for the Video.
2. **Decline it,** using one of these reasons only: [LAWYER: Q-honest-1]
   - It doesn't follow the brief
   - The product isn't shown
   - The question isn't answered
   - The sound or picture is too poor to use
   - It's not the right item
   - It repeats a video we already have
   - It's inappropriate

   You may add a note of up to 500 characters for the Creator. Declines are recorded in Creatory's audit log.
3. **Request one change.** You can ask for one change per Video chain, tied to one item in the brief.
4. **Message the Creator** instead of deciding straight away.

## 10. Honest answers

This is the core of Creatory. By using it you agree that:

- **You pay for following the brief, not for the opinion.** A Creator who shows the product, answers the question and follows the brief has done the job, whether their answer is positive, negative or mixed. [LAWYER: Q-honest-1] [LAWYER: Q-honest-2]
- **There is no decline reason for a negative answer, and you must not use another reason to decline a Video because the answer is unfavourable.** [LAWYER: Q-honest-2]
- **You must not leave a Video unpicked because its answer is negative** (section 11). [LAWYER: Q-honest-3]
- **You must not choose which approved Answers to publish, keep published or withdraw based on whether they are positive or negative.** [LAWYER: Q-honest-6]
- **Answers are "how it fits me", not "yes" or "no".** The right answer depends on the person's body, size and use. Your brief should invite that. [LAWYER: Q-honest-5]
- **Talk before you decline.** If a Video is unclear, message the Creator or request a change.
- You must not ask Creators, inside or outside Creatory, to change their opinion, and you must not pay or reward them for a positive one. [LAWYER: Q-honest-7]

> Drafting note: publish and withdraw are written to the audit log, but nothing checks why an Answer was or wasn't published. There is no sentiment field to audit against. [LAWYER: Q-honest-4]

## 11. The picking window and "not picked"

- At the deadline, or if you close the Posting early, it moves to a **7-day picking window** if any Video is ready or still coming. Otherwise it closes. Creatory reminds you 2 days and 1 day before the window ends.
- **When a Posting fills** (you have approved the number of Answers you wanted), any other Ready Videos become **"not picked"**.
- **When the picking window ends,** every Video still waiting becomes "not picked". The Posting is completed if you approved at least one Video, or closed if you approved none.
- "Not picked" Videos are not paid, are not licensed to you, and you may not use them. The Creator is told. No reason from you is recorded. Each "not picked" is written to Creatory's audit log.
- You may close a Posting with no approvals and pay nothing.
- [LAWYER: Q-honest-3 — whether "not picked" without a reason lets a brand quietly leave negative answers unpaid.] [LAWYER: Q-honest-4 — how Creatory should audit it without a sentiment field.]

> Drafting note (gap): when a Posting fills, only Videos already "ready" become "not picked". A Video still being checked or waiting on a change at that moment later becomes "ready" on a completed Posting. It can't be picked and is never marked "not picked". [LAWYER: Q-honest-3]

## 12. What you get when you approve: the Video License

- When you approve a Video, you accept the **Video License** in Schedule A for that Video, version `v1-draft-2026-12`. Its terms are the full statement of your rights to the Video.
- The Creator keeps ownership of the Video. You get a license, not ownership.
- Approval pays the Creator even if you never publish the Answer. Publishing it to your widget and Answer page is a separate step, and you can withdraw it later. Section 10 limits how you choose. [LAWYER: Q-honest-6]
- Creatory records which license version you accepted, who accepted it and when. [LAWYER: Q-accept-4]
- When approving one Video, the full license is shown once per browser session. When approving several at once, you tick "I accept the usage license for these videos." [LAWYER: Q-license-7]

> Drafting note: the license record is kept on the Video only. Approvals write no audit-log row, and no copy of the text is kept. The bulk-approve screen does not show the license text. [LAWYER: Q-accept-4] [LAWYER: Q-license-7]

## 13. Disclosure ("Paid by")

Every Answer made through a Creatory Posting is a paid endorsement and must be disclosed as one. [LAWYER: Q-disclosure-1] [LAWYER: Q-disclosure-6]

- **On Creatory's widget,** every Answer is labelled "Verified owner · Paid by [Brand]" when the ownership proof was verified, otherwise "Owner · Paid by [Brand]". [LAWYER: Q-disclosure-4]
- **On the public Answer page,** "Paid by [Brand]" is shown over and under the Video.
- **When Creatory's video service (Mux) is switched on,** the public copy has "Paid by [Brand]" burned into the picture, with English captions.
- **Today, on staging and live, Mux is not switched on.** The label is shown by the player and widget only, not burned into the Video. [LAWYER: Q-disclosure-2]
- You must not remove, cover or hide the label, and you must not show an Answer in a way that hides it (Video License clause 3).

> Drafting note: old hackathon (Oasis) proof clips still play at `/answers/…` on live with no "Paid by" label and with yes/no verdicts. They are not Answers under this agreement. [LAWYER: Q-other-1]

## 14. Downloads are clean originals

- Downloads are always the **clean original file, with no "Paid by" label** burned in.
- **If you show a downloaded copy anywhere** (your own site player, product pages, marketplace listings, organic social), **you must add a clear disclosure that the Creator was paid by your brand**, at least as clear as "Paid by [Brand]", placed where viewers will see it before or as they watch. [LAWYER: Q-disclosure-3]
- Every download is logged with the Answer, your brand, the team member and the time. If the log can't be written, the download link isn't given.
- Download links are for your team only. Don't share them.
- You can't download a Video once the Creatory team removes it or refunds it.

## 15. Previews before approval

- Before you approve, you may watch a preview only to decide. You get no rights to an unapproved Video, and you must not save, copy, record or use it. [LAWYER: Q-license-10]

## 16. No paid-ad rights in v1

- **Paid advertising use is not available in v1.** You may not use any Answer in paid ads (Meta, TikTok, Google, Amazon sponsored listings or similar), boosted posts or whitelisted creator ads. [LAWYER: Q-ads-1] [LAWYER: Q-ads-2]
- Video License clause 2 calls paid-ad use "a separate add-on that the creator must agree to". **That add-on does not exist yet**, and there is no way for a Creator to agree to it in the app. [LAWYER: Q-ads-1]
- If you use an Answer in a paid ad, Creatory may take it down and suspend your brand. [LAWYER: Q-ads-3]

## 17. Takedowns and removals

- If the Creatory team removes an Answer, or the Creator has a legal reason to withdraw it, you must stop showing it, including downloaded copies, within 7 days of being told (Video License clause 6). [LAWYER: Q-license-4]
- Creators can withdraw a Video only until you approve it. There is no in-app way for a Creator to ask for a takedown after approval. [LAWYER: Q-license-4]
- Removed Answers are no longer shown on the widget or the Answer page.

## 18. Refunds, reversals and chargebacks

- **Before approval,** money stays in your reservation or Wallet and you are not charged for that Video.
- **Reversal during clearing.** For 7 days after approval, the Creator's earnings are "clearing" and not yet paid out. If the Creatory team finds the Video broke the rules, for example the Creator didn't own the item or the Video is fake or AI-made, it can reverse the approval. The price and fee go back to your Wallet, and the Answer is taken down for good. Only the Creatory team can do this; you can ask by reporting the Video. [LAWYER: Q-money-4]
- **After clearing,** Creatory cannot take money back through the app. Any recovery is handled case by case. [LAWYER: Q-money-3]
- **Refunds to your card or bank** are made only by the Creatory team, as set out in section 8.
- **Chargebacks.** If you dispute a top-up with your bank or card issuer, Creatory may:
  - stop your brand using real money
  - hold payouts to Creators you paid
  - send the bank your approved Videos, the license you accepted and our records
  - take the disputed amount back from your Wallet

  You remain responsible for any amount Creatory loses through the dispute. [LAWYER: Q-money-3]

> Drafting note: a Stripe dispute moves nothing in Creatory's ledger. It only alerts the founders, who follow a manual runbook. Removing money approval and holding a creator's payouts are founder admin tools. There is no function that takes money from a Wallet for a dispute; that would be a manual ledger entry. [LAWYER: Q-money-3]

## 19. Reports, blocks and suspension

- You can report a Video, Answer, profile or message. The Creatory team decides reports: it can dismiss them, remove the content or suspend a user. [LAWYER: Q-content-4]
- You can block a Creator. A block stops messages between you and new Videos from them to your brand. Videos already sent stay reviewable, and approved ones stay paid.
- **Suspension.** The Creatory team may suspend a user for breaking the rules. Their brand memberships are suspended too. If a brand is left with no active owner, the brand is suspended, and its Postings and Answers are hidden. [LAWYER: Q-content-4 — notice and appeal] [LAWYER: Q-money-2 — Wallet money of a suspended brand]
- The Creatory team can pause all top-ups or payouts across the platform at any time to protect the money system. [LAWYER: Q-money-5]

## 20. Messages and off-platform dealings

- You can start a message thread only with a Creator who sent you a Video. The Creator can reply.
- Messages are not filtered for emails, phone numbers or links. Keep them about the Posting. You must not use them to pressure a Creator about their opinion (section 10). [LAWYER: Q-content-6]
- [FOUNDERS: proposed rule: you won't hire a Creator you met on Creatory outside Creatory for similar work for 12 months.] [LAWYER: Q-offplatform-1]

## 21. Data you give us

- **Brand details:** name, website, logo, colours, category and team emails. At sign-up, Creatory's AI reads your public website to pre-fill your profile.
- **Shopify:** if you connect Shopify, we ask for a custom-app token with the `read_products` scope, and we only call Shopify's product API with it.
- **Judge.me:** if you connect Judge.me, Creatory reads your published reviews.
- **Your keys:** Shopify and Judge.me keys are stored only on Creatory's own server (Railway), sealed with AES-256-GCM encryption, never in the main app database. They stay there until you connect again with a new key, or until the Creatory team removes them at your request. [LAWYER: Q-privacy-12]
- **Reviews and questions:** Creatory uses AI to find shopper questions in your reviews, product data and public search questions. Quotes kept from reviews have reviewer names, emails, links, order numbers, phone numbers and handles removed. [LAWYER: Q-privacy-12 — our right to use review text and whether a data processing agreement is needed]
- **Payments:** card and bank details go to Stripe, not to Creatory.
- **Your use:** downloads, declines, top-ups and other actions are logged.
- Creatory's Privacy Policy explains how personal data is handled.
- **Shopper emails** collected by the Ask box belong to the shopper's request, not to you. Creatory sends one email when an owner answers and then deletes the address. You don't receive them.

> Drafting note: the app has no "disconnect" for Shopify or Judge.me. Railway has a delete endpoint, but nothing in the app calls it. [LAWYER: Q-privacy-12]

## 22. Your promises

You promise that:

- you have the right to sell the products you post about, and your Postings are true;
- your briefs follow section 10, and you will decide Videos honestly;
- you will keep every Answer disclosed as paid (sections 13 and 14);
- you will use Answers only as the Video License allows, and stop when told to take one down;
- you won't use unapproved or "not picked" Videos;
- you will follow advertising and consumer law where you show Answers. [LAWYER: Q-disclosure-6]

## 23. Creatory's role and limits

- Creatory runs the marketplace, the checks, the Wallet and the widget. Creators are not Creatory's employees or agents. Creatory does not guarantee that any Posting gets Videos, that AI checks are always right, or that any Answer helps sales.
- Ownership proof is a check, not a guarantee. "Owner" without "Verified" means the Creator said they own the item and it was not proven. [LAWYER: Q-disclosure-4]
- [LAWYER: Q-company-4 — warranties, liability cap, indemnities in both directions.]

## 24. Changes, ending this agreement and the law

- We may update this agreement. When the version changes, an owner or admin must accept the new version before they next add money, publish a Posting or approve a Video. [LAWYER: Q-accept-5]
- You can stop using Creatory at any time. Licenses for Answers you already approved and paid for continue under the Video License. [LAWYER: Q-license-8] [LAWYER: Q-money-2 — return of Wallet money on exit]
- Governing law, courts or arbitration: see the Terms of Service. [LAWYER: Q-company-2]
- Contact: [FOUNDERS: contact email].

---

## Schedule A: Video License

The Video License is the document at `app/src/legal/license-v1.md`, **version id `v1-draft-2026-12`**. It is included in this agreement by reference, word for word, and is not changed by it. It is the text shown to brands when they approve a Video, and the version the server checks before accepting an approval.

Points in this agreement that depend on the license:

- Clause 2 (paid ads as an add-on): see section 16. No add-on exists. [LAWYER: Q-ads-1]
- Clause 3 ("stays marked Paid by"): see sections 13 and 14. Downloads carry no label. [LAWYER: Q-disclosure-3]
- Clause 6 (takedown within 7 days): see section 17. No in-app takedown request flow exists. [LAWYER: Q-license-4]
- Clause 8 (the terms win): the Terms of Service draft sets the order in its section 1. [LAWYER: Q-company-3]

Any wording change to the license goes in `docs/build/legal-questions.md` first (Q-license-9). The version changes in the code only after sign-off.

---

Questions for the lawyer: every `[LAWYER: Q-…]` id above is defined in `docs/build/legal-questions.md`. This draft keeps no list of its own.
