import { createClientFromRequest } from "npm:@base44/sdk";
import { applyMuxEvent } from "../../shared/v1/intro-video.ts";
import { callRailway } from "../../shared/railway.ts";
import { sendForCheck } from "../../shared/v1/check-results.ts";
import { dropUploadIfBlocked } from "../../shared/v1/block-guards.ts";
import { makePreview } from "../../shared/v1/previews.ts";
import { appUrlFrom } from "../../shared/v1/notify.ts";
import { videoProvider } from "../../shared/video.ts";

const reply = (status, body) => Response.json(body, { status });

// Mux → Base44. Accepts only events signed with MUX_WEBHOOK_SECRET (checked on the
// raw body, 5-minute window). Answers 404 while Mux isn't set up (dev video mode).
// Safe to repeat: the same event id, or an event for an older upload, changes nothing.
export default async (req) => {
  if (req.method !== "POST") return reply(400, { code: "invalid_input", message: "POST only." });
  const provider = videoProvider();
  if (provider.mode !== "mux") return reply(404, { code: "not_found", message: "Mux isn't set up." });
  const raw = await req.text();
  const sig = await provider.verifyWebhook(raw, req.headers.get("mux-signature"));
  if (!sig.ok) return reply(401, { code: "unauthorized", message: "Bad signature.", reason: sig.reason });
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return reply(400, { code: "invalid_input", message: "Not JSON." });
  }
  try {
    const db = createClientFromRequest(req).asServiceRole.entities;
    // A submission's video is ready: check it, and make the watermarked copy brands watch.
    const onChecking = async (sub) => {
      await sendForCheck({ db, railway: callRailway, sub });
      await makePreview({ db, provider, sub, watermarkUrl: `${appUrlFrom(req)}/preview-watermark.png` });
    };
    // A job video that finishes after its brand and creator blocked each other is withdrawn.
    const dropIfBlocked = (sub) => dropUploadIfBlocked(db, callRailway, sub);
    const result = await applyMuxEvent(db, event, { onChecking, dropIfBlocked });
    return reply(200, { data: { ok: true, ...result } });
  } catch (err) {
    console.error("mux_webhook", event?.type, err?.message);
    return reply(500, { code: "temporary_failure", message: "Try again." }); // Mux retries
  }
};
