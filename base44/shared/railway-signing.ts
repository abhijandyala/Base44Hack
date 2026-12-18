// Signed calls between Base44 and the Railway service.
//
// This exact file also lives at app/base44/shared/railway-signing.ts, where the Base44
// functions (Deno) import it. It is plain JavaScript (types are JSDoc comments, which the
// service's TypeScript checks) and uses only Web Crypto, so it runs unchanged in Node and Deno.
// A test checks the two copies match: change both or neither.
//
// A signed request carries three headers:
//   x-creatory-timestamp  Unix seconds when it was signed
//   x-creatory-nonce      32 random hex characters, never reused
//   x-creatory-signature  "v1=" + HMAC-SHA256(secret, canonical string), in hex
//
// The canonical string is these lines joined by "\n":
//   v1, timestamp, nonce, METHOD, target, SHA-256 of the body in hex
//
// `target` names what is called. For the Railway service it is the URL path with its query
// ("/v1/ping"). For a Base44 function it is "fn:<function name>", because a function does
// not see the public URL it was called on.
//
// Each direction has its own secret, so a leaked Base44 → Railway secret cannot be used to
// call Base44, and the other way around.

export const SIGNATURE_VERSION = 'v1'
export const HEADER_TIMESTAMP = 'x-creatory-timestamp'
export const HEADER_NONCE = 'x-creatory-nonce'
export const HEADER_SIGNATURE = 'x-creatory-signature'
/** How far apart the two clocks may be, and how long a signed request stays valid. */
export const MAX_SKEW_SECONDS = 300
/** Shortest secret either side accepts: 32 characters (for example 32 random bytes as hex is 64). */
export const MIN_SECRET_LENGTH = 32

/**
 * @typedef {object} SignInput
 * @property {string} secret
 * @property {string} method
 * @property {string} target
 * @property {string | Uint8Array} [body]
 * @property {number} [now] Unix seconds; tests set it, callers leave it out.
 * @property {string} [nonce] Tests set it, callers leave it out.
 */

/**
 * @typedef {object} VerifyInput
 * @property {string} secret
 * @property {string} method
 * @property {string} target
 * @property {string | Uint8Array} body
 * @property {(name: string) => string | null | undefined} header Reads a request header by lower-case name.
 * @property {number} [now]
 */

/**
 * @typedef {{ ok: true, nonce: string, timestamp: number }
 *   | { ok: false, reason: 'missing_headers' | 'bad_timestamp' | 'expired' | 'bad_signature' }} VerifyResult
 */

const encoder = new TextEncoder()

/** @param {ArrayBuffer} buffer */
function toHex(buffer) {
  let out = ''
  for (const byte of new Uint8Array(buffer)) out += byte.toString(16).padStart(2, '0')
  return out
}

/** @param {string | Uint8Array | undefined} body */
function toBytes(body) {
  if (body === undefined) return new Uint8Array(0)
  return typeof body === 'string' ? encoder.encode(body) : body
}

/** @param {string} secret */
function checkSecret(secret) {
  if (typeof secret !== 'string' || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`Signing secret missing or shorter than ${MIN_SECRET_LENGTH} characters`)
  }
}

/** @param {Uint8Array} bytes */
async function sha256Hex(bytes) {
  return toHex(await crypto.subtle.digest('SHA-256', /** @type {BufferSource} */ (bytes)))
}

/** @param {string} secret @param {string} message */
async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(message)))
}

/** Compares two strings in time that does not depend on where they differ. @param {string} a @param {string} b */
function sameString(a, b) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

function randomNonce() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return toHex(bytes.buffer)
}

/**
 * @param {{ timestamp: number, nonce: string, method: string, target: string, body: Uint8Array }} parts
 * @returns {Promise<string>}
 */
export async function canonicalString(parts) {
  return [
    SIGNATURE_VERSION,
    String(parts.timestamp),
    parts.nonce,
    parts.method.toUpperCase(),
    parts.target,
    await sha256Hex(parts.body),
  ].join('\n')
}

/**
 * Returns the three headers to add to the request.
 * @param {SignInput} input
 * @returns {Promise<Record<string, string>>}
 */
export async function signRequest(input) {
  checkSecret(input.secret)
  const timestamp = input.now ?? Math.floor(Date.now() / 1000)
  const nonce = input.nonce ?? randomNonce()
  const message = await canonicalString({
    timestamp,
    nonce,
    method: input.method,
    target: input.target,
    body: toBytes(input.body),
  })
  return {
    [HEADER_TIMESTAMP]: String(timestamp),
    [HEADER_NONCE]: nonce,
    [HEADER_SIGNATURE]: `${SIGNATURE_VERSION}=${await hmacHex(input.secret, message)}`,
  }
}

/**
 * Checks the signature and the time window. It does not check that the nonce is new: the
 * caller does that where it can store nonces (the Railway service keeps them in Postgres).
 * @param {VerifyInput} input
 * @returns {Promise<VerifyResult>}
 */
export async function verifySignature(input) {
  checkSecret(input.secret)
  const timestampText = input.header(HEADER_TIMESTAMP)
  const nonce = input.header(HEADER_NONCE)
  const signature = input.header(HEADER_SIGNATURE)
  if (!timestampText || !nonce || !signature) return { ok: false, reason: 'missing_headers' }
  if (!/^\d{1,12}$/.test(timestampText) || !/^[0-9a-f]{32}$/.test(nonce)) {
    return { ok: false, reason: 'bad_timestamp' }
  }
  const timestamp = Number(timestampText)
  const now = input.now ?? Math.floor(Date.now() / 1000)
  if (Math.abs(now - timestamp) > MAX_SKEW_SECONDS) return { ok: false, reason: 'expired' }

  const message = await canonicalString({
    timestamp,
    nonce,
    method: input.method,
    target: input.target,
    body: toBytes(input.body),
  })
  const expected = `${SIGNATURE_VERSION}=${await hmacHex(input.secret, message)}`
  if (!sameString(expected, signature)) return { ok: false, reason: 'bad_signature' }
  return { ok: true, nonce, timestamp }
}
