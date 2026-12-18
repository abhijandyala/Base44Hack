import { verifyFromRailway } from "../../shared/railway.ts";

// Railway → Base44 connection check. Accepts only calls signed by the Railway
// service (SIGNING_SECRET_RAILWAY_TO_BASE44) and echoes the body back. Doesn't use
// handle(): the signature is checked on the raw body before any JSON parsing.
// Safe to run any number of times: it reads and writes nothing.
export default async (req) => {
  if (req.method !== "POST") {
    return Response.json({ code: "invalid_input", message: "POST only." }, { status: 400 });
  }
  let result;
  try {
    result = await verifyFromRailway(req, "rw_ping");
  } catch {
    return Response.json({ code: "invalid_state", message: "This app isn't connected to Railway yet." }, { status: 409 });
  }
  if (!result.ok) {
    return Response.json({ code: "unauthorized", message: "Bad signature.", reason: result.reason }, { status: 401 });
  }
  return Response.json({ data: { ok: true, pong: true, echo: result.body, at: new Date().toISOString() } });
};
