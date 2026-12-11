import { getCaller, requireStaffRetailer } from "../../shared/auth.ts";
import { oasisConfig, oasisFindTeammate, oasisGetRoom, oasisListAgents, oasisRequest, oasisWorkspace } from "../../shared/oasis.ts";
import { handle } from "../../shared/response.ts";

// Staff-only Oasis connection check. Read-only: posts nothing to Oasis.
// Reports whether the key is set (never its value) and whether the workspace,
// room and the three Creatory teammates line up (set up by oasis_setup).
export default handle(async ({ req }) => {
  const caller = await getCaller(req);
  requireStaffRetailer(caller);
  const cfg = await oasisConfig(caller.base44);
  const result = {
    key: cfg.api_key !== null,
    configured: cfg.settings !== null || cfg.room_id !== null,
    org_ok: false,
    room: cfg.room_id !== null,
    room_ok: false,
    planner: { found: false, in_room: false },
    producer: { found: false, in_room: false },
    concierge: { found: false, in_room: false },
    workspace_name: null,
    room_name: null,
    imessage_connected: cfg.settings?.imessage_connected ?? null,
    statuses: {},
    problems: [],
  };
  if (!result.key) {
    result.problems.push("OASIS_API_KEY is not set (Base44 editor → Dashboard → Secrets).");
    return result;
  }
  const ws = await oasisWorkspace(cfg.api_key);
  result.statuses.organization = ws.status;
  result.org_ok = ws.org_id !== null;
  result.workspace_name = ws.org_name;
  if (!result.org_ok) {
    result.problems.push(ws.status === 401 ? "Oasis rejected the key (401)." : `Could not read the Oasis workspace (status ${ws.status}).`);
    return result;
  }
  if (!result.room) {
    result.problems.push("No Oasis room configured yet: an admin runs oasis_setup.");
    return result;
  }
  const { status: roomStatus, room } = await oasisGetRoom(cfg.api_key, ws.org_id, cfg.room_id);
  const messages = await oasisRequest(cfg.api_key, `/rooms/${encodeURIComponent(cfg.room_id)}/messages?limit=1`);
  result.statuses.room = roomStatus;
  result.statuses.room_messages = messages.status;
  result.room_ok = room !== null && messages.ok;
  result.room_name = room?.name ?? null;
  if (!result.room_ok) result.problems.push("The configured room is not reachable with this key.");

  const { agents } = await oasisListAgents(cfg.api_key, ws.org_id);
  const participants = room?.agent_participants ?? [];
  for (const role of ["planner", "producer", "concierge"]) {
    const id = cfg[`${role}_agent_id`];
    result[role].found = id !== null && agents.some((a) => a.agent_id === id);
    result[role].in_room = id !== null && participants.includes(id);
    if (!result[role].found) result.problems.push(`The ${role} teammate was not found: run oasis_setup.`);
    else if (!result[role].in_room) result.problems.push(`The ${role} teammate is not in the room: run oasis_setup.`);
  }
  // Legacy single-teammate secret, still honoured.
  if (cfg.teammate_name) {
    const legacy = await oasisFindTeammate(cfg.api_key, ws.org_id, cfg.teammate_name);
    result.legacy_teammate_found = legacy.teammate !== null;
  }
  return result;
});
