// Oasis REST client for backend functions. Docs: https://joinoasis.com/docs/api
// The key is read from Base44 secrets on the server and never returned, logged
// or sent anywhere except the X-API-Key header to api.joinoasis.com.

import { secrets } from "base44:runtime";

export const OASIS_BASE_URL = "https://api.joinoasis.com/api/v1";
const TIMEOUT_MS = 10_000;

const readSecret = (name) => {
  try {
    const value = secrets.get(name);
    return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
  } catch {
    return null;
  }
};

// { api_key, room_id, teammate_name }, each null when its secret is not set.
export function oasisConfig() {
  return {
    api_key: readSecret("OASIS_API_KEY"),
    room_id: readSecret("OASIS_ROOM_ID"),
    teammate_name: readSecret("OASIS_TEAMMATE_NAME"),
  };
}

// GET/POST against Oasis. Resolves { ok, status, body }; never throws for an
// HTTP error, and reports a network failure or timeout as status 0.
export async function oasisRequest(api_key, path, { method = "GET", body } = {}) {
  try {
    const response = await fetch(`${OASIS_BASE_URL}${path}`, {
      method,
      headers: {
        "X-API-Key": api_key,
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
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

// The workspace the key belongs to: { org_id, org_name } or null.
export async function oasisWorkspace(api_key) {
  const res = await oasisRequest(api_key, "/me/organization");
  const org_id = res.ok && typeof res.body?.org_id === "string" ? res.body.org_id : null;
  return { status: res.status, org_id, org_name: org_id ? (res.body?.org_name ?? null) : null };
}

// The teammate whose name matches (case and spaces ignored): { agent_id, name } or null.
export async function oasisFindTeammate(api_key, org_id, name) {
  const res = await oasisRequest(api_key, `/organizations/${encodeURIComponent(org_id)}/agents`);
  const wanted = name.trim().toLowerCase();
  const match = res.ok && Array.isArray(res.body)
    ? res.body.find((agent) => typeof agent?.name === "string" && agent.name.trim().toLowerCase() === wanted)
    : undefined;
  return { status: res.status, teammate: match ? { agent_id: match.agent_id, name: match.name } : null };
}
