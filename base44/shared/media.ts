// Private media for evidence clips.
//
// Clips live only in Base44 private storage (UploadPrivateFile). Nobody gets a
// permanent link: reviewers and the public receive short-lived signed URLs
// (CreateFileSignedUrl, 60-3600 s) created per request. Withdrawing an answer
// stops new public links at once; a link someone already copied stops working
// when it expires (PUBLIC_URL_SECONDS at most).

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // a 10-20 s phone clip is well under this
export const REVIEW_URL_SECONDS = 600;
export const PUBLIC_URL_SECONDS = 900;

// MP4 / ISO BMFF: bytes 4-7 spell "ftyp".
export async function looksLikeMp4(file) {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  return head.length >= 8 && String.fromCharCode(head[4], head[5], head[6], head[7]) === "ftyp";
}

export async function storePrivateFile(caller, file) {
  const { file_uri } = await caller.base44.asServiceRole.integrations.Core.UploadPrivateFile({ file });
  return file_uri;
}

// A temporary URL for a private file, or null if signing fails (never throws:
// a page should still render without its video rather than fail).
export async function signedUrl(caller, file_uri, seconds) {
  if (typeof file_uri !== "string" || file_uri === "") return null;
  try {
    const { signed_url } = await caller.base44.asServiceRole.integrations.Core.CreateFileSignedUrl({
      file_uri,
      expires_in: seconds,
    });
    return signed_url ?? null;
  } catch (error) {
    console.error("signedUrl failed", error?.message);
    return null;
  }
}
