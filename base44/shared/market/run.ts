// Runs one marketplace handler: load → handle → save. The marketplace is
// the demo's public, two-sided surface: reads are public and, so the demo
// accounts (local sessions without a Base44 login) work, writes are not
// tied to a Base44 user either. Inputs are size-capped. The Oasis pipeline
// functions stay staff-only. See docs/backend.md "Marketplace".

import { createClientFromRequest } from "npm:@base44/sdk";
import { REVIEW_URL_SECONDS } from "../media.ts";
import { ApiError } from "../response.ts";
import { makeHandlers } from "./handlers.ts";
import { loadMarket, nextId, now, saveMarket } from "./store.ts";

const MAX_INPUT_CHARS = 20_000;

export async function runMarket(name, req, input) {
  if (JSON.stringify(input ?? {}).length > MAX_INPUT_CHARS) {
    throw new ApiError("invalid_input", "That request is too large.");
  }
  const base44 = createClientFromRequest(req);
  const state = await loadMarket(base44);
  const signVideo = async (ref) => {
    const video = ref ? state.db.videos.find((v) => v.id === ref) : null;
    if (!video?.file_uri) return null;
    try {
      const { signed_url } = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({ file_uri: video.file_uri, expires_in: REVIEW_URL_SECONDS });
      return signed_url ?? null;
    } catch {
      return null;
    }
  };
  const handlers = makeHandlers({ db: state.db, nextId, now, signVideo });
  const handler = handlers[name];
  if (!handler) throw new ApiError("not_found", `Unknown marketplace function ${name}.`);
  const result = await handler(input ?? {});
  await saveMarket(base44, state);
  return result;
}
