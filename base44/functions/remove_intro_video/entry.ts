import { getUser, requireCreator, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { handle } from "../../shared/response.ts";
import { introOut } from "../../shared/v1/creator-profile.ts";
import { clearedIntro } from "../../shared/v1/intro-video.ts";

// Takes the intro video off the profile (and drops any upload in progress).
export default handle(async ({ req }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "remove_intro_video", limit: 20, windowSeconds: 3600 });
  const profile = await requireCreator(caller, { allowOnboarding: true });
  const next = clearedIntro();
  await caller.base44.asServiceRole.entities.CreatorProfile.update(profile.id, { intro: next });
  return { intro: introOut(next) };
});
