# DRAFT FOR LAWYER REVIEW — NOT LEGAL ADVICE — NOT IN FORCE

**Document:** Creatory Creator Agreement
**Version id:** `creator-v1-draft-2026-12`
**Status:** Draft written from the v1 code for a lawyer to review. It is not in force. Do not rely on it.

How to read this draft:

- `[LAWYER: Q-…]` marks a point that needs a legal decision. The id matches a question in `docs/build/legal-questions.md`, which is the only list of question ids.
- `[FOUNDERS: …]` marks a business fact the founders must fill in.
- "Drafting note" blocks describe what the app does today. They are for the lawyer and must be removed before this is used.

> Drafting note (acceptance as built): a creator must accept the current Terms of Service and this agreement before every video they send for a job, including a new video after a failed check or a change request. Without them the server refuses the upload as "terms outdated". Intro videos are not gated, so a creator's public profile and intro video can be live before they accept anything. Each acceptance keeps the user, account email, document, version, role, creator profile and time, plus an audit-log row. No IP address and no copy of the text is kept. The Privacy Policy is accepted only through a one-time prompt that can be dismissed. The brand side of the Video License is `app/src/legal/license-v1.md` (version `v1-draft-2026-12`). This agreement does not change that text. It supplies the creator's side of it. [LAWYER: Q-accept-1] [LAWYER: Q-accept-4]

---

## 1. Who this agreement is between

This agreement is between you and [FOUNDERS: legal entity name], a [FOUNDERS: entity type and state] at [FOUNDERS: address] ("**Creatory**", "we", "us"). [LAWYER: Q-company-1]

It applies when you use Creatory as a **creator**: someone who films short videos answering shoppers' questions about products they already own.

It sits under Creatory's Terms of Service and works with our Privacy Policy. Section 1 of the Terms of Service says which document wins if they conflict. [LAWYER: Q-company-3]

A few words used below:

- **Job**: a question a brand has posted, with a price and a brief.
- **Brief**: the brand's list of what the video must show or cover.
- **Video**: the recording you upload for a job.
- **Answer**: a video the brand has approved, shown to shoppers.
- **Price**: the amount shown on the job that you are paid if the brand approves your video.

## 2. Who can be a creator

You must be at least 18. [LAWYER: Q-eligibility-1]

> Drafting note: the app does not check age. It asks for an optional age range starting at 18-24 and does not ask for a date of birth.

To be paid you need a US payout account through Stripe, set up as an individual. Creatory is for people in the United States. [LAWYER: Q-eligibility-2]

> Drafting note: the app does not check your country when you sign up. In practice only creators with a US Stripe account can be paid.

You may have one creator profile. Your profile is active once it has a first name and a photo.

You can't film for a brand whose team you belong to, and a video you send to such a brand can't be approved. You must not answer for a brand you work for or are closely connected to. [LAWYER: Q-eligibility-5]

You are an independent creator, not an employee of Creatory or of any brand. You choose which jobs to take, when to film and how. [LAWYER: Q-eligibility-4]

## 3. What you do on Creatory

1. You add items you own to "My stuff".
2. You find a job for one of those items and read the brief.
3. You claim a spot on the job. You then have 24 hours to upload your video, or the spot is released.
4. You film the video on your own device and upload it. It must be 10 to 60 seconds long, upright, with sound.
5. Creatory runs checks on the video (section 6).
6. The brand approves it, declines it, or asks for one change (section 7).
7. If the brand approves it, you are paid the price (section 11).

You can withdraw a video at any time before it is approved. You can't withdraw it through the app after approval (section 9).

## 4. Owning the item and proving it

You may only film items you actually own and have used. Brands never send products for jobs.

When you add an item to "My stuff" you are telling us, and the brand, that you own it. This is your own statement. We rely on it. [LAWYER: Q-disclosure-4]

Some jobs require proof. To prove it:

- the app shows you a 6-character code;
- you write the code on paper and photograph it next to the item within 30 minutes;
- an AI service (Google Gemini) reads the photo. If it reads the exact code and sees the item clearly enough, your proof is verified;
- if not, a Creatory founder looks at it. Only a founder can reject your proof, and only for one of these reasons: we couldn't see the code; the code doesn't match; the photo doesn't show the item; the photo looks like a screen or printout; the photo is too dark or blurry.

When your proof is verified, your answers on brand sites say "Verified owner". Otherwise they say "Owner".

Don't fake proof. Don't use a photo of someone else's item, a screen or a printout.

## 5. Honest answers

Creatory exists so shoppers can hear honestly how a product works for real owners. These rules protect that.

**Say what is true for you.** Answer the question from your own use. A good answer explains how the item fits *you*: your body, your size, your use. It is not a flat "yes" or "no". Briefs written with our tool ask for how it works for you and tell brands not to ask for a flat yes or no. [LAWYER: Q-honest-5]

**Pay depends only on following the brief, not on what you say.** A brand may decline your video only for one of these fixed reasons: [LAWYER: Q-honest-1]

- It doesn't follow the brief
- The product isn't shown
- The question isn't answered
- The sound or picture is too poor to use
- It's not the right item
- It repeats a video we already have
- It's inappropriate

There is no reason for "the answer was negative". A brand may add a short note (up to 500 characters) that you will see. Every decline is recorded in Creatory's audit log.

**No one scores your opinion.** Creatory's checks never rate how positive, enthusiastic or good your answer is. Our AI check is told that a negative answer answers the question just as well as a positive one.

**Brands can talk to you instead of declining.** A brand can message you about a video you sent it. You can reply. A brand can also ask for one change per video, tied to one item in the brief. You decide whether to make it.

**Brands are not allowed to buy a better opinion.** You should never change what you honestly think because a brand asked. If a brand pushes you to, report it (section 16). [LAWYER: Q-honest-7]

Please know these limits of v1:

- A brand writes its own brief. Creatory checks its length, not that every item is something you can objectively meet. [LAWYER: Q-honest-5]
- A brand doesn't have to pick every video. When a job fills, ready videos that weren't approved are marked "not picked". When the picking window closes, videos still waiting are marked "not picked". No reason is recorded. You are told, and your spot is freed. Both are recorded in the audit log. You keep your video. [LAWYER: Q-honest-3]

> Drafting note (gap): when a job fills, only videos already "ready" are marked "not picked". A video still being checked at that moment, or waiting on a change, later becomes "ready" on a finished job. It can't be picked, is never marked "not picked", and its creator gets no notice. [LAWYER: Q-honest-3]

## 6. Checks on your video

When you upload a video, Creatory checks it before the brand sees it.

Automatic fails (no human needed): too short or too long; not upright; no sound; the upload is broken; or it is an exact copy of a video already on Creatory. Your own earlier attempt at the same job doesn't count as a copy.

Other checks are done with AI services (section 10 and the Privacy Policy):

- OpenAI's moderation service looks at frames and the transcript for unsafe content.
- Google Gemini makes a transcript and checks whether the product is visible, whether the question is answered, and whether the video looks AI-generated.

These AI checks only pass a video or flag it for a person to review. They don't reject it on their own. If a check is flagged, a founder decides. A founder can fail a flagged video only as unsafe content or as likely AI-generated. [LAWYER: Q-content-7] [LAWYER: Q-content-5]

## 7. How brands decide

A brand team owner or admin may approve your video. Any team member may decline it or ask for a change.

A job has a deadline of 3 to 60 days. When the deadline passes, or the brand closes the job early, the brand has 7 more days to pick from videos that are ready. After that, any video not approved is "not picked".

When your video is approved:

- you are owed the price;
- the brand gets the license in section 9;
- an Answer is created, labelled "Paid by [Brand]".

You are paid when the brand approves, even if the brand never puts the answer live. The brand decides whether to publish the answer and may withdraw it later. Brands must not choose which answers to publish based on whether they are positive or negative. [LAWYER: Q-honest-6]

## 8. Your files stay yours

You own your video. You film it on your own device, and you keep the original file.

You may keep it and post it yourself anywhere you like, including on your own social accounts, during and after any job. If you were paid for it, you must clearly say so, for example with "#ad" or "Paid by [Brand]", wherever you post it. [LAWYER: Q-disclosure-5]

> Drafting note: the app does not give creators any "#ad" guidance. This paragraph is the only guidance.

Nothing in this agreement transfers ownership of your video to Creatory or to any brand. You give licenses only, as set out in sections 9 and 10.

## 9. What you give the brand when it approves

By sending a video for a job, you agree that if the brand approves it, you grant that brand the license in Creatory's Video License, version `v1-draft-2026-12` (Schedule A of the Brand Agreement). [LAWYER: Q-license-1] In short:

- **What the brand gets.** A worldwide, non-exclusive right to show your approved video, unchanged except for trimming and captions, on its own website, product pages, marketplace listings and organic social media accounts, for as long as it lists the product. [LAWYER: Q-license-3]
- **What it doesn't get.** Paid advertising use is not included and is not available in v1. There is no way to buy or grant ad rights, so no brand has them. [LAWYER: Q-ads-1]
- **Disclosure.** The brand agrees to keep the video marked "Paid by" the brand and not to remove or hide that. [LAWYER: Q-disclosure-3]
- **No twisting your answer.** The brand agrees not to edit your video to change what you said, or show it in a way that suggests a different answer.
- **You keep your video** (section 8).
- **Taking it down.** If you have a legal reason to withdraw your video, or Creatory removes it for breaking its rules, the brand agrees to stop showing it within 7 days of being told. To ask, contact us at [FOUNDERS: contact email]. [LAWYER: Q-license-4]

> Drafting note: the app has no takedown request for approved videos.

Please understand how the brand's copy works:

- The brand can download the **clean original** file of your approved video, with no label on it. Every download is logged. Downloads stop if Creatory removes the video.
- Before approval, the brand only sees a preview, and may use it only to decide. [LAWYER: Q-license-10]

## 10. What you give Creatory

To run the service you grant Creatory a non-exclusive, worldwide, royalty-free license to do the following with each video you upload, and with your ownership photos: [LAWYER: Q-license-2]

- **Host and store** it, and send it to the service providers listed in our Privacy Policy.
- **Transcode** it into formats that play on the web.
- **Make captions and a transcript** from your voice, including automatic English captions.
- **Burn in the disclosure label**, "Paid by [Brand]", onto the public copy.
- **Fingerprint** it to find exact duplicates. We keep a file hash and a frame hash with your creator id and the job id.
- **Run the checks** in section 6, including sending it to Google Gemini and OpenAI.
- **Show it to the brand** you sent it to, for review.
- **After approval, show the answer** in the brand's Creatory widget on its own website, and on Creatory's public answer page (`/answers/:id`), with your first name, your photo and the "Paid by [Brand]" label.
- **Show your profile** as described in section 12.
- **Keep records** of what happened to it (for example who approved, declined or downloaded it) for safety, money and legal reasons.

How the label is shown:

- When Mux is set up, the public copy has "Paid by [Brand]" burned into the picture, with captions.
- While Mux is not set up (true on staging and live today), the original file plays and the label is shown by the player and the widget, not burned in. [LAWYER: Q-disclosure-2]
- In the widget, the label reads "Verified owner · Paid by [Brand]" or "Owner · Paid by [Brand]". [LAWYER: Q-disclosure-1] [LAWYER: Q-disclosure-4]

This license lasts while the video is on Creatory, and for any longer time the law requires us to keep records. [LAWYER: Q-license-2] You also agree that we and the brand may use your first name, photo and voice as they appear in your video and the creator card next to it, for these purposes only. [LAWYER: Q-license-5]

**What is in your video is your responsibility.** You confirm that you have the rights to everything in it: music, other people, artwork and logos other than the product. Don't film children (section 15). [LAWYER: Q-license-6]

## 11. Getting paid

**The price.** The brand sets the price for each job, at or above the minimum shown in the app. If the brand approves your video, you are owed that full price. [LAWYER: Q-money-8]

**No fees for you.** Creators pay nothing to use Creatory. Creatory's fee (5% of the price plus $1 per approved video) is paid by the brand, on top of the price. It is not taken from your pay.

**Stripe.** Payouts go through Stripe Connect Express. To be paid you must set up a Stripe Express account through Stripe's own onboarding. Stripe checks your identity and collects your bank details there. Creatory never sees your full bank details. By setting up payouts you agree to Stripe's Connected Account Agreement (https://stripe.com/connect-account/legal) and Stripe's terms, which are between you and Stripe. Creatory shares your email and your Creatory ids with Stripe to set up the account. [LAWYER: Q-money-7]

**Clearing.** After approval, the price sits in "clearing" for 7 days. Then it becomes available to pay out.

**Payday.** Every Friday, from about 15:00 UTC, Creatory sends your available balance to your Stripe account and starts a payout to your bank. If your available balance is under $50, it waits until the first Friday of the month and goes out then, whatever the amount. How long your bank takes after that is up to Stripe and your bank.

**If you haven't set up payouts.** Your money waits. We remind you at most once every 30 days. [LAWYER: Q-money-9]

**Early pilot jobs.** Some jobs published before the wallet system was built are paid by hand by the founders.

All amounts are in US dollars.

## 12. Your profile and what others see

Your public profile page shows your first name, your photo, your region, any details you set as public, your items and your intro video. Your age range is never public.

For each body or use detail (height, sizes, body shape, skin tone, hair type, use case) you choose who sees it: everyone, only brands you've sent a finished video to, or no one. Body details start as "only brands you've sent a video to". [LAWYER: Q-privacy-6]

The Privacy Policy explains what we store and who processes it.

## 13. Holds, reversals and money you owe back

**Payout holds.** Creatory may put your payouts on hold, for example while we look into a report, a dispute, a suspected fake, or a payment problem. While on hold you keep earning and your money keeps clearing, but nothing is paid out until we lift the hold. If your account is suspended, your payouts are held, and the hold stays until we lift it separately. Creatory may also pause all payouts for everyone for safety reasons. [LAWYER: Q-money-5]

**Reversal during clearing.** While a payment is still in its 7-day clearing period, a Creatory founder may reverse it if we find the video broke this agreement, for example because you don't own the item or the video is fake or AI-made. The price goes back to the brand, the answer is taken down for good, and you get a notice with the founder's written reason. This applies only to jobs paid from a brand wallet. [LAWYER: Q-money-4]

> Drafting note: in the code a founder can reverse any approved wallet video that is still clearing, with a required free-text note that the creator sees. It is not limited to a report or to the "not the owner" and "fake or AI" reasons. There is no appeal step. [LAWYER: Q-money-4]

**After clearing.** Once money has cleared, the app can't take it back. If we later find you broke this agreement (for example, faked ownership), we may hold your future payouts, suspend you, and ask you to return the money. [LAWYER: Q-money-4]

**Card chargebacks.** If a brand's card or bank payment is reversed after you were paid, we don't take that money back from you automatically. We may hold payouts while we look into it. [LAWYER: Q-money-3]

## 14. Taxes

You are responsible for your own taxes on what you earn.

Creatory intends to have Stripe collect your tax details (such as a W-9) during payout setup and issue any required tax forms. This is not configured yet. Which tax form applies is open. [LAWYER: Q-money-6]

## 15. Conduct

You agree not to:

- film an item you don't own, or fake your proof;
- upload a video that is AI-generated, edited to mislead, or someone else's; [LAWYER: Q-content-5]
- say anything you don't honestly believe about the product, or accept anything from a brand to change your answer;
- film children, or show anyone who hasn't agreed to be filmed; [LAWYER: Q-content-2]
- film products in banned categories: products with medical or supplement claims, weapons, adult products, alcohol, tobacco or cannabis; [LAWYER: Q-content-1]
- harass anyone, or send spam, in messages or videos;
- create more than one creator profile, or film for a brand whose team you are on;
- use Creatory to arrange paid work with a brand outside Creatory; [LAWYER: Q-offplatform-1]
- try to break, overload or get around Creatory's checks.

> Drafting note: the app does not block banned categories or check for children.

Messages are not filtered. Please don't share personal contact details you don't want shared. [LAWYER: Q-content-6]

## 16. Reports, blocks and suspension

**Reports.** You can report a message, job, answer or profile you see. Brands can report videos sent to them. Founders review reports and may dismiss them, remove the content, or suspend the person. [LAWYER: Q-content-4]

**Blocks.** You can block a brand, and a brand can block you. A block stops messages between you and stops you sending that brand new videos. Videos already sent stay reviewable and are paid if approved.

**Suspension.** Creatory may suspend you if you break this agreement or the Terms of Service. If suspended, your creator profile is suspended, your payouts are held, and your memberships on brand teams are suspended. [LAWYER: Q-content-4] [LAWYER: Q-money-5]

**Removal.** Creatory may remove any video or answer that breaks its rules. We'll tell the brand to stop showing it (section 9).

## 17. Ending

**You can stop at any time.** Stop taking jobs and withdraw any videos not yet approved. Approved videos stay licensed to the brand under section 9. To close your account, contact us at [FOUNDERS: contact email]. [LAWYER: Q-privacy-2] [LAWYER: Q-license-8]

> Drafting note: the app has no way to delete an account.

**We can end this agreement** by suspending or closing your account, as set out in section 16.

**What happens to your money.** Money already owed to you for approved videos is still paid, unless it is reversed or held under section 13. [LAWYER: Q-money-5]

**What survives.** The brand licenses for approved videos, Creatory's right to keep records, and sections 8, 13, 14 and 18 survive the end of this agreement. [LAWYER: Q-license-8]

## 18. Other terms

**Changes.** We may update this agreement. Each version has an id. If we make a material change, we'll tell you and ask you to accept the new version before your next upload for a job. [LAWYER: Q-accept-5]

**Liability, disputes and governing law.** These are set out in the Terms of Service. [LAWYER: Q-company-2] [LAWYER: Q-company-4]

**Contact.** [FOUNDERS: contact email].

---

Questions for the lawyer: every `[LAWYER: Q-…]` id above is defined in `docs/build/legal-questions.md`. This draft keeps no list of its own.
