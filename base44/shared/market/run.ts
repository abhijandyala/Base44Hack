// Runs one marketplace handler: load → authorize → handle → save. authorize()
// (guard.ts) checks who is calling against the brand or creator the request is
// about and passes on only allowlisted fields. Inputs are size-capped.

import { getUser } from "../access.ts";
import { REVIEW_URL_SECONDS } from "../media.ts";
import { ApiError } from "../response.ts";
import { bridgeV1 } from "./bridge.ts";
import { authorize, marketContext } from "./guard.ts";
import { makeHandlers } from "./handlers.ts";
import { loadMarket, nextId, now, saveMarket } from "./store.ts";

const MAX_INPUT_CHARS = 20_000;

export async function runMarket(name, req, input) {
  if (JSON.stringify(input ?? {}).length > MAX_INPUT_CHARS) {
    throw new ApiError("invalid_input", "That request is too large.");
  }
  const caller = await getUser(req);
  const base44 = caller.base44;
  const state = await loadMarket(base44);
  const safeInput = await authorize(name, input, state.db, marketContext(caller, req));
  await bridgeV1(name, safeInput, state.db, base44);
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
  const result = await handler(safeInput);
  await saveMarket(base44, state);
  return result;
}
