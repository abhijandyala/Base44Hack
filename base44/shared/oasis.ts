// Oasis REST client for backend functions. Docs: https://joinoasis.com/docs/api
// The key is read from the Base44 secret OASIS_API_KEY on the server and is never
// returned, logged or sent anywhere except the X-API-Key header to Oasis.
// The room and teammate ids come from the OasisSettings row that oasis_setup
// writes (OASIS_ROOM_ID / OASIS_TEAMMATE_NAME secrets are honoured if present).

import { secrets } from "base44:runtime";

export const OASIS_BASE_URL = "https://api.joinoasis.com/api/v1";
const TIMEOUT_MS = 15_000;
export const TEAMMATE_NAMES = { planner: "Creatory Planner", producer: "Creatory Producer", concierge: "Creatory Concierge" };
export const ROOM_NAME = "Creatory";

const readSecret = (name) => {
  try {
    const value = secrets.get(name);
    return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
  } catch {
    return null;
  }
};

export const oasisKey = () => readSecret("OASIS_API_KEY");

// { api_key, org_id, room_id, planner_agent_id, producer_agent_id, concierge_agent_id, teammate_name, settings }
export async function oasisConfig(base44) {
  const [settings] = await base44.asServiceRole.entities.OasisSettings.filter({ key: "default" }, "-updated_date", 1).catch(() => []);
  return {
    api_key: oasisKey(),
    org_id: settings?.org_id ?? null,
    room_id: readSecret("OASIS_ROOM_ID") ?? settings?.room_id ?? null,
    planner_agent_id: settings?.planner_agent_id ?? null,
    producer_agent_id: settings?.producer_agent_id ?? null,
    concierge_agent_id: settings?.concierge_agent_id ?? null,
    teammate_name: readSecret("OASIS_TEAMMATE_NAME"),
    settings: settings ?? null,
  };
}

// Resolves { ok, status, body }; never throws for an HTTP error; status 0 = network failure or timeout.
export async function oasisRequest(api_key, path, { method = "GET", body } = {}) {
  try {
    const response = await fetch(`${OASIS_BASE_URL}${path}`, {
      method,
      headers: { "X-API-Key": api_key, Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    let parsed = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
    return { ok: response.ok, status: response.status, body: parsed };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

export async function oasisWorkspace(api_key) {
  const res = await oasisRequest(api_key, "/me/organization");
  const org_id = res.ok && typeof res.body?.org_id === "string" ? res.body.org_id : null;
  return { status: res.status, org_id, org_name: org_id ? (res.body?.org_name ?? null) : null };
}

export async function oasisListAgents(api_key, org_id) {
  const res = await oasisRequest(api_key, `/organizations/${encodeURIComponent(org_id)}/agents`);
  return { status: res.status, agents: res.ok && Array.isArray(res.body) ? res.body : [] };
}

// The teammate whose name matches (case and spaces ignored), or null.
export async function oasisFindTeammate(api_key, org_id, name) {
  const { status, agents } = await oasisListAgents(api_key, org_id);
  const wanted = name.trim().toLowerCase();
  const match = agents.find((a) => typeof a?.name === "string" && a.name.trim().toLowerCase() === wanted);
  return { status, teammate: match ? { agent_id: match.agent_id, name: match.name } : null };
}

export async function oasisGetRoom(api_key, org_id, room_id) {
  const res = await oasisRequest(api_key, `/organizations/${encodeURIComponent(org_id)}/rooms?room_ids=${encodeURIComponent(room_id)}`);
  const room = res.ok && Array.isArray(res.body) ? res.body.find((r) => r?.id === room_id) : undefined;
  return { status: res.status, room: room ?? null };
}

export async function oasisPostMessage(api_key, room_id, { content, mentions = [], idempotency_key }) {
  return oasisRequest(api_key, `/rooms/${encodeURIComponent(room_id)}/messages`, {
    method: "POST",
    body: { content, mentions, ...(idempotency_key ? { idempotency_key } : {}) },
  });
}

export async function oasisListMessages(api_key, room_id, limit = 50) {
  const res = await oasisRequest(api_key, `/rooms/${encodeURIComponent(room_id)}/messages?limit=${limit}`);
  return { status: res.status, messages: res.ok && Array.isArray(res.body?.messages) ? res.body.messages : [] };
}

// Replies to a message. Teammates answer in the message's thread, which the room
// listing does not include. Not in the public API reference: this is the endpoint
// the Oasis web app uses (verified 2026-12-11). Returns [] when unavailable.
export async function oasisThread(api_key, room_id, root_message_id) {
  const res = await oasisRequest(api_key, `/rooms/${encodeURIComponent(room_id)}/threads/${encodeURIComponent(root_message_id)}`);
  const body = res.body;
  const replies = body?.replies;
  const list = Array.isArray(body)
    ? body
    : Array.isArray(replies)
      ? replies
      : Array.isArray(replies?.messages)
        ? replies.messages
        : Array.isArray(replies?.items)
          ? replies.items
          : Array.isArray(body?.messages)
            ? body.messages
            : [];
  const shape = {
    top: body && typeof body === "object" ? Object.keys(body).slice(0, 12) : typeof body,
    replies: Array.isArray(replies) ? `array(${replies.length})` : replies && typeof replies === "object" ? Object.keys(replies).slice(0, 12) : typeof replies,
  };
  const thinking_agent_ids = Array.isArray(replies?.thinking_agent_ids) ? replies.thinking_agent_ids : undefined;
  return { status: res.status, messages: list, shape, thinking_agent_ids };
}
