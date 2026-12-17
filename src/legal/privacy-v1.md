# DRAFT FOR LAWYER REVIEW — NOT LEGAL ADVICE — NOT IN FORCE

**Document:** Creatory Privacy Policy
**Version id:** `privacy-v1-draft-2026-12`
**Status:** Draft written from the v1 code for a lawyer to review. It is not in force. Do not rely on it.
**Last updated:** [FOUNDERS: date it takes effect]

How to read this draft:

- `[LAWYER: Q-…]` marks a point that needs a legal decision. The id matches a question in `docs/build/legal-questions.md`, which is the only list of question ids.
- `[FOUNDERS: …]` marks a fact only the founders can fill in.
- "Drafting note" blocks describe what the app does today. They are for the lawyer and must be removed before this is used.
- The policy describes what the code does today (December 2026). Where the code falls short of what a policy would normally promise, the draft says so and flags it rather than promising more.

## 1. Who we are

Creatory ("we", "us") runs a marketplace where brands pay people who already own a product to film short, honest answers to shoppers' questions. Brands show those answers on their own sites.

Creatory is operated by [FOUNDERS: legal entity name], [FOUNDERS: address]. [LAWYER: Q-company-1]

This policy covers:

- the Creatory website and app, including public pages such as `/marketplace`, `/jobs/…`, `/creators/…` and `/answers/…`;
- the Creatory answer widget that brands put on their own websites, including its "Ask" box;
- emails we send.

It does not cover a brand's own website, apart from our widget on it. The brand's own privacy policy covers the rest of its site.

## 2. The short version

- **Creators:** we keep what you put in your profile, your videos, the photos you take to prove you own an item, and what our checks find in them. Brands see your first name, photo and region. Brands see your other details only if you choose, and some only after you send them a video.
- **AI checks:** we send videos and ownership photos to AI services to check them. The checks never score whether you liked the product.
- **Shoppers:** you can use the widget without giving us anything. If you ask a question and tick the box, we keep your email to send you one email when an owner answers. Then we drop it.
- **IP addresses:** we never write your IP address to our tables. We use a hashed form of it to stop abuse.
- **Money:** Stripe handles card, bank and identity details. We don't see your card number or bank account number.
- **We don't sell your personal information.** [LAWYER: Q-privacy-1]

## 3. What we collect

### 3.1 Everyone who visits

- **Requests to our servers.** Like any website, our servers and our hosting providers receive your IP address and browser details when you load a page, use the widget or watch a video. See section 4.4 for what we do with IP addresses.
- **Storage in your browser.** See section 8.

### 3.2 Shoppers using the widget on a brand's site

- **Widget use.** The widget counts views, taps and watch time. These counts are stored per minute, per answer, with no personal information.
- **The Ask box.** If you ask a question, we keep the words of your question. A brand may see them as an example of what shoppers ask.
- **Your email, only if you choose.** If you type your email *and* tick "Email me once when an owner answers", we keep your email with the question. When an owner's answer to that question is published, we send you one email and then delete your address. We keep only the times you asked and when we emailed. We keep at most 50 emails per question.
- **Reports.** You can report an answer without signing in. We keep your report, the reason, any note you add, and a keyed hash of your IP address (never the address itself), so one person can't flood us with reports.

> Drafting note: if a question is never answered, the email stays with no time limit. The widget shows no privacy link next to the consent box. [LAWYER: Q-privacy-5]

### 3.3 Anyone with an account

- **Sign-in details.** Your name and email, held by our hosting provider Base44, which runs sign-in. You can sign in with email and password or with Google.
- **Account settings.** Your role, whether you are using Creatory as a brand or a creator, and your email preferences.
- **Legal acceptances.** When you accept our terms, this policy, the Creator Agreement or the Brand Agreement, we keep which document and version you accepted, when, as which role, for which brand or creator profile, and the email on your account at that time. We also write an entry in our audit log.
- **Messages.** Messages you send or receive on Creatory, up to 2,000 characters each. Brands can start a conversation only with a creator who sent them a video. The creator can reply.
- **Notifications.** The in-app notices we send you, and whether each email was sent.
- **Reports and blocks** you make, and reports about you and what we decided.
- **A record of important actions** (our "audit log"): who did what and when, for example a brand declining a video, a posting changing, a wallet top-up, accepting a legal document, or an action by a Creatory founder. Some rows include the values before and after the change, and a note.

> Drafting note: the live app still has Microsoft, Facebook and Apple sign-in switched on until the founders approve turning them off (`docs/build/sign-in.md`; the target setting is `app/base44/auth/config.jsonc`). If they are still on at launch, list them here. [LAWYER: Q-other-2]

### 3.4 Creators

- **Profile.** First name, a photo, your region (a short free-text area; we refuse street addresses and zip codes), and optionally an age range and an intro video.
- **Details about you, if you add them.** Height, top size, bottom size, US shoe size, body shape, skin tone, hair type and how you use products. You choose who sees each one: everyone, only brands you have sent a video to, or nobody. Body details start as "only brands you have sent a video to". [LAWYER: Q-privacy-6]
- **Your items ("My stuff").** Items you say you own, the variant, roughly when you got them, and who can see each one.
- **Ownership proof.** When a job asks for proof, you photograph the item next to a short code we give you. We keep the photo, the code, what our AI check found, and a founder's decision and note if a founder reviewed it. [LAWYER: Q-privacy-7]
- **Videos.** The videos you send for jobs: the file, the job, the result of each check (section 5), the brand's decision and any note, change requests and the license record when a brand approves.
- **Payouts.** To pay you, we create a Stripe Express account for you. We send Stripe your email and our internal ids. Stripe collects your identity and bank details directly. We keep your Stripe account id, which details Stripe still needs from you, and your earnings and payout history.

> Drafting note: age range is optional and starts at 18-24. No date of birth is collected and nothing stops a minor signing up (see section 11). We do not collect tax ids ourselves. The intent is for Stripe to collect tax details during payout setup; Stripe's tax settings are not configured yet. [LAWYER: Q-money-6]

### 3.5 Brands and brand team members

- **Brand details.** Name, website, logo, colors, category, and the website address we read at sign-up to set up your brand.
- **Team.** Each member's email, role and status. Invite links are stored only as a one-way hash.
- **Store connections.** If you connect Shopify or Judge.me, we store your access key on our separate server, sealed with AES-256-GCM encryption, never in the main app. For Shopify we ask for a token with the `read_products` scope and only call Shopify's product API. The key stays sealed until you connect again with a new key or our team removes it.
- **Products, questions, reviews.** Your products, the shopper questions we find for you, and quotes from your published reviews. When we keep a review quote, we don't keep the reviewer's name or email, and we strip emails, links, order numbers, phone numbers, @handles and "my name is…" from the text.
- **Postings and decisions.** Your jobs, briefs, and every approve, decline and change request.
- **Money.** Wallet top-ups (who asked for them and the amounts), your Stripe customer id, refunds, and your wallet history. You pay through Stripe's own checkout page; we don't see your card or bank account number. We keep the messages Stripe sends us about each payment in full. These can include the payer's name and email and the last digits of a card.
- **Downloads.** Every time someone on your team downloads a video, we record which answer, which brand, which person, and when.

> Drafting note: review quotes, shopper questions and Shopify catalog data come from the brand's own customers and store. There is no "disconnect" function in the app for Shopify or Judge.me, so a brand cannot remove its key itself. [LAWYER: Q-privacy-12]

## 4. How we use it

### 4.1 To run the marketplace

To show jobs, take videos, let brands review and approve them, show approved answers, move money and pay creators, send notices, record legal acceptances, and keep the audit log.

### 4.2 To match creators and jobs

When a brand publishes a job, we email the creators who listed that product in My stuff, except creators the brand has blocked or who blocked the brand.

A job can also say who fits (for example a size range). When you look at a job, we use all your details, including hidden ones, to show you whether you fit. That is shown only to you. Brands see only the details you set to "everyone" or "brands I've sent a video to".

> Drafting note: the new-job email does not apply the job's fit rules, and today it also reaches creators who later removed the item from My stuff. [LAWYER: Q-privacy-4]

### 4.3 To keep Creatory honest and safe

To check that videos are real and new, that creators own the item, to handle reports and blocks, to suspend accounts that break the rules, and to answer payment disputes.

### 4.4 IP addresses

We never write an IP address to our tables. We use hashed forms in three places:

- **Rate limits.** Our functions and our server count requests by a hash of your IP so no one can flood us. These counters are deleted after one day.
- **Widget events.** The same, for the widget's counts.
- **Signed-out reports.** A keyed hash is kept with the report, so we can spot repeat reports.

> Drafting note: how each hash is made, and whether a kept hash is still personal information, is set out in the question list. [LAWYER: Q-privacy-10]

### 4.5 Emails

We send emails about your account and activity: a new video, a decision, a payout, a message, a low wallet, and new jobs for products you listed.

> Drafting note: the account settings let a user switch marketing and digest emails off and the setting is saved, but the email sender never reads it. Every email is sent, including the new-job emails to creators, and there is no unsubscribe link. Until this is fixed the policy cannot promise an opt-out. [LAWYER: Q-privacy-4]

## 5. How we use AI

We use AI to check videos and photos, never to decide pay on its own. A person makes the final call on anything the AI flags. [LAWYER: Q-content-7]

### 5.1 Ownership photos

We send your proof photo, the code and the item's name to Google Gemini. Your item counts as verified only if the AI reads the exact code and sees the item with high confidence. Otherwise a Creatory founder looks at the photo. The AI never rejects a photo; only a founder can, and only for a reason from a fixed list.

### 5.2 Videos

When you send a video, we:

1. **check the basics automatically:** length (10 to 60 seconds), upright, has sound, and the file works;
2. **check it is new:** we make two digital fingerprints of the file (a hash of the file and a hash of its decoded frames) and compare them with earlier videos. These are file fingerprints, not face or voice recognition. We keep them with your creator id and the job;
3. **check for unsafe content:** we send still frames and the transcript (up to 8,000 characters) to OpenAI's moderation service;
4. **check it answers the job:** we send the video, the job's question and the product to Google Gemini. It writes a transcript and says whether the product is visible, whether the question is answered, and whether the video looks AI-generated.

We keep the AI's full answer, including the transcript and the moderation result, and a link to the file it checked.

**We never score whether you liked the product.** The check is told that a negative answer answers the question just as well as a positive one. There is no rating, sentiment or quality score anywhere in our system.

With our video provider Mux switched on, Mux also makes English captions for approved answers.

### 5.3 Brand set-up and questions

- When a brand signs up, the AI built into Base44 reads the brand's website to fill in its details.
- When a brand creates a job, the same AI drafts a brief.
- To find shopper questions, we send a brand's review text, shopper questions and product catalog to Google Gemini.
- We may also send search terms to DataForSEO to see what people ask on Google.

> Drafting note: most AI services are not switched on yet (the Gemini, OpenAI, Mux and DataForSEO slots are blank). While blank, every check falls back to a person. Videos show faces and voices, and photos may show hands and homes. [LAWYER: Q-privacy-8]

## 6. Who can see what

- **Anyone, signed in or not:**
  - approved answers (the video, the creator's first name and photo, and "Paid by [Brand]");
  - creator profile pages (first name, photo, region, intro video, and the details and items the creator set to "everyone");
  - job listings.
- **Brands you sent a video to:** your video, its checks, the details you set to "brands I've sent a video to", and your age range if you gave it. Age range is never public.
- **Brands that approve your video:** they can download the clean original file, without the "Paid by" label, and use it under the Video License.
- **Your brand team:** what you do inside that brand.
- **Creatory founders (our admins):**
  - flagged videos, ownership photos, reports, disputes, payout holds and people;
  - the content of a reported message;
  - access to the stored data, which they need to run the service and answer data requests.
- **The person you message.**

> Drafting note: ownership photos, and videos while Mux is off, are not yet in private signed storage. [LAWYER: Q-privacy-7] [LAWYER: Q-license-10]

## 7. Who we share it with

We don't sell your personal information. We don't share it for ads, and we don't show ads.

We share it with the service providers below, only so they can run Creatory for us. We also share it when the law requires, to protect people or Creatory, or as part of a sale or merger of Creatory.

| Provider | What they do | What they get |
|---|---|---|
| **Base44** (with Cloudflare in front) | hosting, sign-in, main database, file storage, built-in AI | everything in the main app: accounts, profiles, photos, videos (when Mux is off), messages, questions, legal acceptances |
| **Railway** | our second server and database for money, checks and jobs | money records, AI check results and transcripts, fingerprints, download log, sealed store keys, hashed IPs |
| **Stripe** | brand payments, creator payouts and identity checks | brand payment details (entered on Stripe's page), creator email, ids, and the identity and bank details Stripe collects |
| **Mux** | video hosting, captions, the burned-in "Paid by" label | videos; viewers' playback requests |
| **Resend** | sending email | your email address and the email's content |
| **Google (Gemini)** | AI checks and question finding | videos, ownership photos, codes, questions, review text, product catalog |
| **OpenAI** | safety moderation | video frames and transcripts |
| **DataForSEO** | search questions | search terms about products (no personal data) |
| **Google** | sign-in with Google | sign-in only |
| **Shopify, Judge.me** | read a brand's products and reviews, at the brand's request | the brand's access key, used to call them |
| **Slack or Discord** (optional) | internal alerts to our team | alert messages |

> Drafting note: two more are true today and need a decision. The live app uses an older system ("Oasis") with an API key set; old staff functions send it scrubbed shopper questions and shopper contacts who consented in the hackathon version. Old hackathon tables still exist and may hold personal data. These should be cleared before launch or listed here. Resend, Mux, Gemini, OpenAI, DataForSEO and the alert webhook are not switched on yet. While Resend is off, emails are written to the function logs instead. [LAWYER: Q-privacy-11] [LAWYER: Q-privacy-8]

**Brands** are not our service providers. When a brand approves your video, it receives the file and uses it under the Video License and its agreement with us. Its own privacy policy then applies to what it does with it.

## 8. Cookies and storage in your browser

**On the Creatory site** we don't use advertising cookies. We store a few things in your browser so the app works:

| Name | Where | Why |
|---|---|---|
| `base44_access_token` | local storage | keeps you signed in |
| `creatory.session.v1`, `creatory.pending_role` | local storage | remembers whether you're using Creatory as a brand or creator |
| `creatory.discover.search_tips_dismissed` | local storage | remembers you closed a tip |
| `creatory_demo_data` | local storage | on test builds only: whether sample data is shown |
| `creatory.signin_return` | session storage | returns you to the right page after sign-in |
| `app-mfa-pkce:<app id>` | session storage | a one-time code used to finish a Google sign-in that needs two-step verification |
| `creatory-license-<version>` | session storage | shows a brand the Video License once per session |

Session storage clears when you close the tab. Local storage stays until you sign out or clear it.

**Our hosting provider's scripts.** Base44 adds its own scripts to every page, which include analytics. They may set their own cookies or storage. [LAWYER: Q-privacy-9]

**The widget** on a brand's site sets no cookies and uses no browser storage. It sends its counts with no cookies attached. Videos load from Mux or Base44 only when you tap one.

## 9. How long we keep it

What happens today:

- **Shopper emails** from the Ask box are deleted after the one email is sent.
- **Rate-limit counters** (hashed IPs) are deleted after one day.
- **Widget counts** are deleted after 40 days.
- **One-time request codes** are deleted when they expire.
- **Store keys** (Shopify, Judge.me) are kept until the brand connects again with a new key or our team removes them.
- **Items you remove** from My stuff are hidden and marked removed, not erased.
- **Legal acceptances** are never deleted. They are our record of what you agreed to.
- **Money records** (wallet, top-ups, payouts, refunds and Stripe's payment messages) are never deleted. Our money ledger is built so it can't be changed. These records hold ids, not names, but Stripe's messages can hold a name and email (section 3.5). [LAWYER: Q-privacy-3]
- **Everything else** is kept while your account exists.

Gaps the policy must not paper over:

1. **There is no account-deletion button or function.** Deletion is done by hand by a founder, following our internal process. [LAWYER: Q-privacy-2]
2. **There is no time limit for videos, proof photos, transcripts or fingerprints.** This covers declined, not-picked, failed and withdrawn videos, and preview copies. We also have no time limit for the audit log, legal acceptances, notifications or messages. [LAWYER: Q-privacy-3]
3. **Email preferences are saved but not honoured** (section 4.5). [LAWYER: Q-privacy-4]
4. **A brand cannot remove its store keys itself.** There is no disconnect function. [LAWYER: Q-privacy-12]

> Drafting note: once periods are decided, the founders will add them here and build the deletion jobs. Open items from the internal process (`docs/build/data-requests.md`, "Open questions") feed Q-privacy-2 and Q-privacy-3.

## 10. Your choices and rights

**What you can do in the app:**

- Edit your profile and choose who sees each detail.
- Remove items from My stuff.
- Withdraw a video before it is approved. After a brand approves it, it is licensed to that brand; see the Creator Agreement for takedowns.
- Block a brand or creator, and report content.
- Choose not to give an email in the Ask box.

**Requests to us.** You can ask us to:

- send you a copy of your data;
- correct it;
- delete your account and data.

Email [FOUNDERS: privacy contact email] from the email you sign in with. For your safety, we act only on requests from that address, and we send data only to it. A shopper who gave an email in the Ask box can ask us to delete it from the address they gave.

We aim to finish within 30 days. [LAWYER: Q-privacy-1]

**What we keep after deletion.** When we delete an account:

- We delete or anonymise your profile, photos, videos, proof photos, AI check results, transcripts, fingerprints, messages you sent and notifications.
- Your approved answers are taken down, and we tell the brand. [LAWYER: Q-license-8]
- We keep money records, legal acceptances and the audit log, because the law and our payment records need them. Personal text in the audit log is removed.
- We keep reports about you as a record of what we decided.
- Stripe keeps its own records. Creators close their Stripe account with Stripe.
- A brand that downloaded your approved video before deletion holds its own copy under the license.

> Drafting note: this matches the manual process in `docs/build/data-requests.md`. Whether answers must come down, or can stay licensed to the brand that paid, is open. [LAWYER: Q-privacy-2] [LAWYER: Q-license-8]

## 11. Children and age

Creatory is for adults 18 and over. Don't use it if you are under 18. Don't show children in videos or ownership photos. [LAWYER: Q-eligibility-1] [LAWYER: Q-content-2]

> Drafting note: both are founder decisions only. The code has no age gate and no check for children in videos. The age range choices start at 18-24, but the field is optional. The widget and public pages are open to anyone.

## 12. Where Creatory works

Creatory is offered in the United States. All amounts are in US dollars, and creators need a US payout account. Where each provider stores data: [FOUNDERS: confirm each provider's data location before stating it] [LAWYER: Q-privacy-1]

> Drafting note: sign-up has no country check; only payouts are limited, because Stripe accounts are created as US individuals. The widget runs on brand sites anyone can visit, so non-US shoppers will reach it. [LAWYER: Q-eligibility-2] [LAWYER: Q-privacy-1]

## 13. Security

- Our main tables are not open to the browser. They are read only through our server functions, which check who is asking.
- Brand store keys are encrypted on a separate server. Invite links are stored only as hashes.
- Payments, bank details and identity checks stay with Stripe.

No system is perfectly secure. If a breach affects your personal information, we will tell you as the law requires. [LAWYER: Q-privacy-1]

## 14. Changes to this policy

When we change this policy, we will update the version and date at the top. For a significant change, we will tell signed-in users in the app or by email before it takes effect. [LAWYER: Q-accept-5]

> Drafting note (acceptance as built): signed-in users see a one-time prompt to accept the terms and this policy. They can dismiss it with "Not now", and nothing requires it; adding money, publishing jobs, approving videos and sending job videos need the terms but not this policy. Demo sessions and signed-out visitors never see it. The policy is shown at `/legal/privacy`. When the version id changes, the prompt shows again. [LAWYER: Q-accept-3] [LAWYER: Q-accept-6]

## 15. Contact

[FOUNDERS: legal entity name]
[FOUNDERS: postal address]
Privacy questions and requests: [FOUNDERS: privacy contact email]
[LAWYER: Q-company-1]

---

Questions for the lawyer: every `[LAWYER: Q-…]` id above is defined in `docs/build/legal-questions.md`. This draft keeps no list of its own.
