import { getCaller, requireStaffRetailer } from "../../shared/auth.ts";
import { oasisConfig, oasisFindTeammate, oasisRequest, oasisWorkspace } from "../../shared/oasis.ts";
import { handle } from "../../shared/response.ts";

// Staff-only Oasis connection check. Read-only: posts nothing to Oasis.
// Reports whether each secret is set (never its value) and whether the key,
// workspace, room and teammate all line up. HTTP statuses are included so a
// failure is diagnosable; response bodies and the key are never returned.
export default handle(async ({ req }) => {
  requireStaffRetailer(await getCaller(req));

  const config = oasisConfig();
  const result = {
    key: config.api_key !== null,
    room: config.room_id !== null,
    teammate: config.teammate_name !== null,
    org_ok: false,
    room_ok: false,
    teammate_found: false,
    teammate_in_room: false,
    workspace_id: null,
    workspace_name: null,
    room_name: null,
    teammate_id: null,
    statuses: {},
    problems: [],
  };

  if (!result.key) result.problems.push("OASIS_API_KEY is not set.");
  if (!result.room) result.problems.push("OASIS_ROOM_ID is not set.");
  if (!result.teammate) result.problems.push("OASIS_TEAMMATE_NAME is not set.");
  if (!result.key) return result;

  const workspace = await oasisWorkspace(config.api_key);
  result.statuses.organization = workspace.status;
  result.org_ok = workspace.org_id !== null;
  result.workspace_id = workspace.org_id;
  result.workspace_name = workspace.org_name;
  if (!result.org_ok) {
    result.problems.push(
      workspace.status === 401
        ? "Oasis rejected the key (401): it is missing, mistyped or revoked."
        : `Could not read the Oasis workspace (status ${workspace.status}).`,
    );
    return result;
  }

  if (result.room) {
    const room = encodeURIComponent(config.room_id);
    const messages = await oasisRequest(config.api_key, `/rooms/${room}/messages?limit=1`);
    result.statuses.room_messages = messages.status;
    const listed = await oasisRequest(
      config.api_key,
      `/organizations/${encodeURIComponent(workspace.org_id)}/rooms?room_ids=${room}`,
    );
    result.statuses.room_list = listed.status;
    const roomRecord = Array.isArray(listed.body) ? listed.body.find((r) => r?.id === config.room_id) : undefined;
    result.room_ok = messages.ok && roomRecord !== undefined;
    result.room_name = roomRecord?.name ?? null;
    if (!result.room_ok) {
      result.problems.push(
        `The room is not reachable with this key (messages ${messages.status}, listed ${roomRecord !== undefined}).`,
      );
    }

    if (result.teammate) {
      const found = await oasisFindTeammate(config.api_key, workspace.org_id, config.teammate_name);
      result.statuses.teammates = found.status;
      result.teammate_found = found.teammate !== null;
      result.teammate_id = found.teammate?.agent_id ?? null;
      result.teammate_in_room =
        found.teammate !== null && (roomRecord?.agent_participants ?? []).includes(found.teammate.agent_id);
      if (!result.teammate_found) {
        result.problems.push("No teammate in this workspace has the name in OASIS_TEAMMATE_NAME.");
      } else if (!result.teammate_in_room) {
        result.problems.push("The teammate is not a participant of the room, so a mention will not wake it.");
      }
    }
  }

  return result;
});
