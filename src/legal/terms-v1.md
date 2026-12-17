# DRAFT FOR LAWYER REVIEW — NOT LEGAL ADVICE — NOT IN FORCE

**Document:** Creatory Terms of Service
**Version id:** `terms-v1-draft-2026-12`
**Status:** Draft written from the v1 code for a lawyer to review. It is not in force. Do not rely on it.

How to read this draft:

- `[LAWYER: Q-…]` marks a point that needs a legal decision. The id matches a question in `docs/build/legal-questions.md`, which is the only list of question ids.
- `[FOUNDERS: …]` marks a business fact the founders must fill in.
- "Drafting note" blocks describe what the app does today. They are for the lawyer and must be removed before this is used.

---

## 1. About these terms

These terms are an agreement between you and [FOUNDERS: legal entity name], [FOUNDERS: entity type and state], [FOUNDERS: address] ("Creatory", "we", "us"). Contact: [FOUNDERS: contact email]. [LAWYER: Q-company-1]

They apply to everyone who uses Creatory: brands and their team members, creators, and shoppers who watch answers in a brand's widget or on an answer page. [LAWYER: Q-accept-3]

Two more documents apply on top of these terms:

- **Brand Agreement**, for brands. Its Schedule A is the Video License (version `v1-draft-2026-12`) that a brand accepts when it approves a video.
- **Creator Agreement**, for creators.

Our **Privacy Policy** explains what data we keep and who processes it.

**Which document wins.** If documents conflict, this order applies: (1) these terms, (2) the Brand Agreement or the Creator Agreement, (3) the Video License. One exception: the Video License's specific limits on how a video may be used control the use of that video. [LAWYER: Q-company-3]

> Drafting note (acceptance as built): each document has a version id that the server checks. Brand owners and admins must accept the current terms and the Brand Agreement, for that brand, before they add money, publish a job or approve a video. Creators must accept the current terms and the Creator Agreement before every video they send for a job, including a new video after a failed check or a change request. Any other signed-in user sees a one-time prompt for the terms and the Privacy Policy, which they can dismiss with "Not now"; nothing requires it. Brand members who are not owners or admins, signed-out shoppers and demo sessions accept nothing. A missing or old version is refused as "terms outdated". Each acceptance keeps the user, account email, document, version, role, brand or creator profile and time, plus an audit-log row. No IP address and no copy of the text is kept. The texts are shown at `/legal/terms`, `/legal/privacy`, `/legal/creator` and `/legal/brand`. [LAWYER: Q-accept-1] [LAWYER: Q-accept-2] [LAWYER: Q-accept-3] [LAWYER: Q-accept-4] [LAWYER: Q-accept-6]

## 2. What Creatory is

Creatory is a marketplace. Brands post paid jobs that ask a real question about a product. Creators who already own that product film a short video answering it. The brand reviews the video and decides whether to approve and pay for it. Approved answers can be shown on the brand's site, through the Creatory widget, and on a public answer page, marked as paid.

Creatory is not the creator's employer or agent. Creatory is not the brand's agent. We run the platform, hold and move the money through our payment partner, and enforce these terms. [LAWYER: Q-company-4]

## 3. Accounts

- You sign in with one of the methods on the sign-in page. The app is set up for Google and for email with a password.
- Keep your sign-in details safe. You are responsible for what happens under your account.
- One account can act as a creator, as a member of one or more brands, or both.
- Give true information. Don't create an account for someone else or pretend to be someone else.
- Don't create extra accounts to get around a block, a suspension or a limit.

> Drafting note: the live app still has Microsoft, Facebook and Apple sign-in switched on until the founders approve turning them off (`docs/build/sign-in.md`; `app/base44/auth/config.jsonc` is the target setting). [LAWYER: Q-other-2]

**Brand teams.** Anyone with an account can create a brand and becomes its owner. The owner can invite admins and members. What each role can do is shown in the app. In short:

- Only an owner or admin can approve and pay for videos, publish or withdraw answers, publish or close jobs, add money to the brand's wallet, connect a store or review source, and invite members.
- Only the owner can remove a member.
- Any member can draft jobs, decline a video or ask for a change, download approved files, and message creators who sent the brand a video.

The brand is responsible for everything its team members do on Creatory. [LAWYER: Q-eligibility-3]

## 4. Who can use Creatory

- You must be at least 18. [LAWYER: Q-eligibility-1]
- Creatory v1 is for people and businesses in the United States. Creators can only be paid through a US Stripe account. [LAWYER: Q-eligibility-2]
- If you use Creatory for a business, you confirm you are allowed to bind that business to these terms. [LAWYER: Q-eligibility-3]
- You can't use Creatory if we have suspended you, or if the law doesn't allow you to.

> Drafting note: there is no age check anywhere in the app and no date of birth is collected. The optional age range starts at "18-24" but can be left blank. There is no country check at sign-up; only payouts are limited to US Stripe accounts. All amounts are in US dollars.

**Brands and real money.** A brand needs our approval before it can add real money to its wallet by card or bank. We can give or take away that approval at any time. [LAWYER: Q-money-10]

## 5. Honest answers

Honest answers are the point of Creatory. A negative answer, like "the medium is too short for me at 6'5", is as useful to a shopper as a positive one. These rules apply to everyone.

**For brands:**

- A job asks how the product works for the creator. It must not ask for a flat yes or no, and must not tell the creator what opinion to give. [LAWYER: Q-honest-5]
- A brief may say what to show and what question to answer. It must not require praise, a rating, or a particular conclusion. [LAWYER: Q-honest-1]
- You may decline a video only for one of these reasons:
  - It doesn't follow the brief
  - The product isn't shown
  - The question isn't answered
  - The sound or picture is too poor to use
  - It's not the right item
  - It repeats a video we already have
  - It's inappropriate
- A negative or unflattering opinion is never a reason to decline. There is no "negative answer" reason, and you must not use another reason to cover one. [LAWYER: Q-honest-2]
- You must not leave a video unpicked because its answer is negative. [LAWYER: Q-honest-3]
- You must not choose which approved answers to publish, keep published or withdraw based on whether they are positive or negative. [LAWYER: Q-honest-6]
- Instead of declining, you can message the creator or ask for one change tied to one brief item. You must not use either to ask a creator to change their opinion. [LAWYER: Q-honest-7]
- You must not edit, cut or frame an approved video so that it says something different from what the creator said.

**For creators:**

- Answer from your own real use of a product you own.
- Say what you actually think. Don't say what you think the brand wants to hear.

**What Creatory does:**

- Our automatic checks look at whether a video plays, is the right length and shape, has sound, is new, shows the product, answers the question, was filmed by a person, and is safe. They never score sentiment, enthusiasm or quality.
- Every decline is recorded with its reason. Videos that were not picked, and answers that were published or withdrawn, are logged.

> Drafting note (gaps): (1) The brief is free text written by the brand; the server checks only length. [LAWYER: Q-honest-5] (2) When a job fills, or its 7-day picking window closes, ready videos left over are marked "not picked" with no reason from the brand. A brand could leave honest negative answers unpicked this way. Both cases are logged. [LAWYER: Q-honest-3] (3) After approval, only the brand decides whether an answer is published or withdrawn. These actions are logged, but nothing checks why. [LAWYER: Q-honest-6] (4) There is no sentiment field, and the planned audit comparing approval rates of positive and negative answers was never built. [LAWYER: Q-honest-4]

## 6. Disclosure: "Paid by"

Every approved answer is paid for by a brand. Shoppers must always be able to see that.

- Every answer made through a Creatory job carries the label **"Paid by [Brand]"**. [LAWYER: Q-disclosure-1]
- In the widget the label reads "Verified owner · Paid by [Brand]" when the creator's ownership photo was verified, and "Owner · Paid by [Brand]" when it was not. [LAWYER: Q-disclosure-4]
- On the public answer page, the label is shown over the video and under it.
- When our video service is turned on, the public copy of the video also has "Paid by [Brand]" burned into the picture, with captions.
- When our video service is not turned on, the label is shown by the player and the widget only, not in the video file itself. [LAWYER: Q-disclosure-2]

**Brands:** the file you download after approval is the clean original, with no label. Wherever you show a downloaded copy, you must add a clear "Paid by" disclosure yourself, and you must never remove or hide a disclosure we added. The Brand Agreement and the Video License set out the details. [LAWYER: Q-disclosure-3] [LAWYER: Q-disclosure-6]

**Creators:** if you post your own copy of a paid video anywhere, you must disclose that you were paid, for example with "#ad", as the law requires. [LAWYER: Q-disclosure-5]

> Drafting note: the video service (Mux) is not turned on today on staging or live, so the label is player-only. The app shows no "#ad" guidance to creators anywhere. "Powered by Creatory" is not in the widget. [LAWYER: Q-disclosure-7] The public `/answers/…` address also still serves old hackathon (Oasis) proof clips. Those pages carry no "Paid by" label and show yes/no verdicts ("Yes, it fits" / "No, it doesn't fit"). They must be removed or changed before launch. [LAWYER: Q-other-1] [LAWYER: Q-privacy-11]

## 7. Rules for content and conduct

**You must not post, upload or send:**

- A video of a product you don't own, or that someone else filmed.
- A video made or altered by AI to look like a real person's answer. [LAWYER: Q-content-5]
- A copy of another video, including your own from another job.
- Anything illegal, hateful, harassing, sexual, violent or threatening.
- Children in a video. [LAWYER: Q-content-2]
- Anyone else's face, voice or private details without their permission. [LAWYER: Q-license-6]
- Your home address, other people's addresses, or other private information you don't want shared. Check the frame for mail and house numbers.
- Medical, health or supplement claims, or other claims you can't back up.
- Spam, scams, malware or links meant to mislead.

**Brands must not post jobs for these products:** [FOUNDERS: confirm list] products with medical or supplement claims, weapons, adult products, alcohol, tobacco or cannabis. [LAWYER: Q-content-1]

> Drafting note: the banned list is a founder decision only. The app does not check it; a brand can pick the category "other". No check for children in videos exists either.

**You must not:**

- Film for, or approve videos for, a brand whose team you are on. The live app blocks this. [LAWYER: Q-eligibility-5]
- Use another person's account, or share yours.
- Pay or accept money for a Creatory job outside Creatory, or use Creatory to meet someone and then do the same kind of deal off Creatory to avoid our fee. [LAWYER: Q-offplatform-1]
- Use messages to harass, pressure a creator to change their opinion, or ask for personal contact details for an off-platform deal. [LAWYER: Q-content-6]
- Scrape, copy or resell Creatory content or data, except as the Brand Agreement allows for approved videos.
- Try to get around our checks, limits, blocks or security, or probe or overload our systems.
- Use Creatory to break any law, including consumer protection and advertising law.

> Drafting note: messages are not filtered for emails, phone numbers or links.

## 8. Reports, blocks and suspension

**Reports.** You can report:

- a message, if you are in that conversation
- a video sent to your brand, if you are on that brand's team
- an answer, a job or a creator profile you can see
- an answer, if you are signed out

Report reasons are: spam, harassment, fake or AI, not the owner, inappropriate, and other. There are daily limits on how many reports one person can send.

We review reports. We may dismiss a report, remove the content, or suspend the account behind it. We may also act without a report. [LAWYER: Q-content-4]

**Blocks.** A brand and a creator can block each other. While a block is in place, they can't message each other, the creator can't send new videos to that brand, and the creator won't get emails about that brand's new jobs. Videos already sent stay open for review and payment.

**Suspension.** We may suspend an account if we believe it broke these terms, put others at risk, or exposes Creatory to legal risk. When we suspend a person:

- their creator profiles are suspended and their payouts are held;
- their brand memberships are suspended;
- a brand left with no active owner is suspended, and its answers and jobs are hidden.

Lifting a suspension does not by itself release held payouts; we review those separately. [LAWYER: Q-money-5]

We may also remove a message, remove an answer, or hold a creator's payouts while we look into a problem. See the Brand Agreement and the Creator Agreement for how money is handled.

## 9. Who owns what

**Creators** own their original videos. By sending a video, a creator gives Creatory the rights it needs to run the service, and on approval gives the brand the Video License. The Creator Agreement sets those rights out. [LAWYER: Q-license-1] [LAWYER: Q-license-2]

**Brands** own their names, logos, product data and the text of their jobs. A brand lets Creatory use these to show its jobs, answers and widget, and to draft briefs and suggested questions. When a brand connects a store or review source, it confirms it may let us read that data. [LAWYER: Q-privacy-12]

**Creatory** owns the app, the widget, our software, our designs and our name. You may not copy them except as these terms allow. If you send us feedback, we may use it freely. [LAWYER: Q-other-3]

**Shoppers** may watch answers for their own shopping. They may not copy or reuse them.

**Copyright complaints.** If you think content on Creatory infringes your rights, contact us at [FOUNDERS: copyright email]. [LAWYER: Q-content-3]

## 10. Money (overview)

Full money terms are in the Brand Agreement and the Creator Agreement. In short:

- The brand sets the price for each video, at least the minimum shown in the app and at most $1,000. [LAWYER: Q-money-8]
- For each video it approves, the brand pays the price plus Creatory's fee of 5% of the price (rounded) plus $1. The fee is on top of the price.
- Creators pay nothing. The creator receives the full price.
- A brand adds money to a wallet through our payment partner, Stripe, by card or bank transfer. When a job is published, money for every answer it asks for is set aside. Money set aside but not used goes back to the wallet when the job ends. [LAWYER: Q-money-1]
- A brand pays when it approves, even if it never publishes the answer.
- Creators are paid through Stripe Connect Express. Creators accept Stripe's Connected Account Agreement when they set up payouts. Money clears for 7 days after approval, then is paid on Fridays. If a creator is owed less than $50, it is paid on the first Friday of the month. [LAWYER: Q-money-7]
- We may hold a creator's payouts. While a payment is still in its 7-day clearing period, we may reverse it back to the brand's wallet if we find the video broke our rules, for example that the creator didn't own the item or the video was fake or AI. We tell the creator why. [LAWYER: Q-money-4] [LAWYER: Q-money-5]
- Creatory intends to have Stripe collect creators' tax details during payout setup. This is not configured yet. Which tax form applies is open. [LAWYER: Q-money-6]

> Drafting note (gaps): there is no way in the app for a brand to withdraw unused wallet money; only a founder can refund to the card or bank. [LAWYER: Q-money-2] Card chargebacks move nothing in our ledger and only alert the founders; there is no way to take money back from a creator once it has cleared. [LAWYER: Q-money-3] Some early pilot jobs are paid by hand.

## 11. Shoppers

You don't need an account to watch answers in a brand's widget or on an answer page, or to report an answer. [LAWYER: Q-accept-3]

If you use the Ask box, you can tick "Email me once when an owner answers" and give your email. We send one email when an answer is published and then delete your address. The Privacy Policy explains this. [LAWYER: Q-privacy-5]

Answers are the personal views of the people who made them, based on their own use. They are not advice from Creatory or the brand. The brand paid for each one.

> Drafting note: the live build still shows sample (demo) brands, creators and answers from the hackathon build. The front end always shows them on the live build; only localhost and staging have a switch to hide them. Shoppers could mistake these for real paid answers. [LAWYER: Q-other-1]

## 12. Automatic checks and "Verified owner"

We use automated tools, including AI services from our providers, to check videos and ownership photos. They can be wrong. A person on our team or the brand makes the decisions that matter, except for checks that fail automatically (the wrong length or shape, no sound, an exact copy, or a broken upload). [LAWYER: Q-content-7]

"Verified owner" means the creator photographed the item next to a code we gave them, and our check or our team accepted the photo. It does not mean we guarantee who owns the item, how it was bought, or anything the creator says about it. "Owner" without "Verified" means the creator said they own it. [LAWYER: Q-disclosure-4]

## 13. Disclaimers

[LAWYER: Q-company-4 — confirm wording and capitals required by state law]

Creatory is provided "as is" and "as available". To the extent the law allows, we make no promises that it will be uninterrupted, error-free or secure, that checks will catch every problem, or that any job will get answers or any video will be approved.

We don't control what creators say or what brands sell. We are not responsible for products, for how they perform, or for decisions shoppers make based on an answer.

## 14. Limit of liability

To the extent the law allows:

- We are not liable for indirect, incidental, special or consequential losses, or lost profits, data or goodwill.
- Our total liability to you for all claims is limited to the greater of (a) the fees you paid to Creatory in the 12 months before the claim, and (b) $100. [LAWYER: Q-company-4]
- For creators, this limit does not reduce money we owe you for approved and cleared videos.

Some places don't allow these limits, so they may not apply to you.

## 15. Your responsibility to us

If you break these terms or the law, and someone makes a claim against Creatory because of it, you will cover our reasonable costs and losses. [LAWYER: Q-company-4]

Brands are responsible for their own use of videos, including any use outside what the Video License allows. [LAWYER: Q-ads-3]

## 16. Disputes

**Between users.** If a brand and a creator disagree, they should try to sort it out first. Either can send us a report. We may help, but we don't have to, and our decision on reports, removals and holds is final within Creatory. [LAWYER: Q-content-4]

**With us.** Contact us first at [FOUNDERS: contact email] and give us 30 days to try to resolve it.

If we can't, [LAWYER: Q-company-2 — governing law and courts, or arbitration with a class-action waiver and small-claims carve-out]. These terms are governed by the laws of [LAWYER: Q-company-2 — state], without regard to conflict-of-law rules.

## 17. Changes to Creatory and to these terms

We may change or stop parts of Creatory at any time.

We may change these terms. Each version has its own version id. When we make a change that matters, we will tell you in the app or by email and ask you to accept the new version. Until you accept it, you may not be able to add money, publish jobs, approve videos or send videos. [LAWYER: Q-accept-5]

> Drafting note: when the version id changes, the server refuses top-ups, publishing, approvals and job videos until the user accepts the new version, and the one-time prompt shows again. There is no notice email or notice period built. See the note in section 1.

## 18. Ending your use

You can stop using Creatory at any time. To close your account, contact us at [FOUNDERS: contact email]. [LAWYER: Q-privacy-2]

> Drafting note: there is no account-deletion function in the app.

We may suspend or close your account under section 8.

When an account ends:

- Video Licenses already granted for approved videos continue, as the Brand Agreement and Creator Agreement say. [LAWYER: Q-license-8]
- Money owed for approved and cleared videos is still paid, unless it is held or reversed under those agreements. [LAWYER: Q-money-5]
- Unused brand wallet money is handled as the Brand Agreement says. [LAWYER: Q-money-2]
- Sections 9, 10 (for money already owed), 13, 14, 15, 16 and 18 keep applying.

## 19. Other terms

- These terms, the Brand Agreement or Creator Agreement, the Video License and the Privacy Policy are the whole agreement between you and us about Creatory.
- If a court finds part of these terms can't be enforced, the rest still applies.
- If we don't enforce a term right away, we can still enforce it later.
- You can't transfer these terms to someone else without our OK. We may transfer them if Creatory is sold or reorganized.
- Notices to you go to the email on your account or appear in the app. Notices to us go to [FOUNDERS: contact email].

---

Questions for the lawyer: every `[LAWYER: Q-…]` id above is defined in `docs/build/legal-questions.md`. This draft keeps no list of its own.
