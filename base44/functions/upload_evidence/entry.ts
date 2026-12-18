import { findById, getCaller, requireSignedIn, requireTaskAccess } from "../../shared/auth.ts";
import { MAX_UPLOAD_BYTES, looksLikeMp4, storePrivateFile } from "../../shared/media.ts";
import { withOperation } from "../../shared/operations.ts";
import { ApiError, handle } from "../../shared/response.ts";

// The assigned contributor uploads the clip for their task.
// multipart/form-data: file (MP4, at most 50 MB), task_id, operation_id (optional).
// Stores it privately and returns { video_ref, size_bytes }: video_ref is an
// upload id bound to this task and this contributor, and is what
// submit_evidence takes. The storage location is never returned.
const OPEN_STATUSES = ["approved", "revision_requested"];

const fieldError = (field, message) =>
  new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

export default handle(
  async ({ req }) => {
    const caller = requireSignedIn(await getCaller(req));

    let form;
    try {
      form = await req.formData();
    } catch {
      throw new ApiError("invalid_input", "Send the clip as multipart/form-data with a file field.");
    }
    const task_id = form.get("task_id");
    const operation_id = form.get("operation_id");
    const file = form.get("file");
    if (typeof task_id !== "string" || task_id.trim() === "" || task_id.length > 64) throw fieldError("task_id", "task_id is required");
    if (operation_id !== null && (typeof operation_id !== "string" || operation_id.length > 100)) {
      throw fieldError("operation_id", "operation_id must be text, at most 100 characters");
    }
    if (!(file instanceof File)) throw fieldError("file", "file is required: attach the MP4 clip");

    const db = caller.base44.asServiceRole.entities;
    const [task] = await findById(db.FilmTask, task_id);
    if (!task) throw new ApiError("not_found", "That task does not exist.");
    requireTaskAccess(caller, task, "contributor");
    if (!OPEN_STATUSES.includes(task.status)) {
      throw new ApiError("invalid_state", `This task is ${task.status.replace("_", " ")}, so it isn't taking new clips.`);
    }

    if (file.size === 0) throw fieldError("file", "The file is empty.");
    if (file.size > MAX_UPLOAD_BYTES) throw fieldError("file", `The clip must be at most ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`);
    const typeOk = ["video/mp4", "application/octet-stream", ""].includes(file.type);
    if (!typeOk || !(await looksLikeMp4(file))) throw fieldError("file", "The clip must be an MP4 video.");

    const store = async () => {
      const file_uri = await storePrivateFile(caller, file);
      const upload = await db.EvidenceUpload.create({
        retailer_id: task.retailer_id,
        task_id: task.id,
        uploaded_by_email: caller.email,
        file_uri,
        content_type: "video/mp4",
        size_bytes: file.size,
        original_name: typeof file.name === "string" ? file.name.slice(0, 200) : null,
        status: "uploaded",
        operation_id: operation_id ?? null,
      });
      return { video_ref: upload.id, size_bytes: file.size };
    };

    // An operation_id makes a retried upload return the first upload instead of storing a second copy.
    return operation_id
      ? withOperation(caller, { function_name: "upload_evidence", operation_id, retailer_id: task.retailer_id }, store)
      : store();
  },
  { parseJson: false },
);
