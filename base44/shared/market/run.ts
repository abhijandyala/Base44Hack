// Runs one marketplace handler: load → authorize → handle → save. authorize()
// (guard.ts) checks who is calling against the brand or creator the request is
// about and passes on only allowlisted fields. Inputs are size-capped.

import { getUser } from "../access.ts";
import { rateLimit } from "../rate-limit.ts";
import { REVIEW_URL_SECONDS } from "../media.ts";
import { ApiError } from "../response.ts";
import { bridgeV1, hideInactiveV1 } from "./bridge.ts";
import { authorize, marketContext, oldMarketOnLive } from "./guard.ts";
import { makeHandlers } from "./handlers.ts";
import { loadMarket, nextId, now, saveMarket } from "./store.ts";

const MAX_INPUT_CHARS = 20_000;
// Every call reads the whole MarketRecord table (loadMarket runs before authorize(),
// which needs it), refused calls included. So every marketplace function is limited:
// 120 a minute per user when signed in, per IP when signed out.
const MARKET_LIMIT = { limit: 120, windowSeconds: 60 };

export async function runMarket(name, req, input) {
  if (JSON.stringify(input ?? {}).length > MAX_INPUT_CHARS) {
    throw new ApiError("invalid_input", "That request is too large.");
  }
  const caller = await getUser(req);
  await rateLimit(caller, { name, ...MARKET_LIMIT });
  const base44 = caller.base44;
  const ctx = marketContext(caller, req);
  // Closed on live (guard.ts): empty lists, not found, writes refused. Nothing is loaded.
  const closed = oldMarketOnLive(name, ctx);
  if (closed?.error) throw closed.error;
  if (closed) return closed.result;
  // Demo fixtures are seeded into an empty table only off the live app.
  const state = await loadMarket(base44, { seed: !ctx.isLive });
  const safeInput = await authorize(name, input, state.db, ctx);
  await bridgeV1(name, safeInput, state.db, base44);
  await hideInactiveV1(name, state.db, base44, safeInput);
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
