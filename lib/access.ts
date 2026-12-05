/**
 * PIN-gate access control (shared constants + token seed).
 *
 * The gate PIN is never stored in plain text — only its SHA-256 hex digest.
 * Override at deploy time with the NULLPRINT_PIN_HASH env var (a SHA-256 hex
 * digest of the desired PIN). The default digest below is sha256("5421").
 */
export const PIN_HASH =
  process.env.NULLPRINT_PIN_HASH ??
  "479de61e68a1f232b16498c726ae6afb6de766da18472e8fcbc4bcc5eb153d8b";

/** Cookie that carries the derived access token after a successful unlock. */
export const ACCESS_COOKIE = "np_access";

/** Cookie lifetime: 7 days, in seconds. */
export const ACCESS_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

/**
 * Access token derivation input: accessToken = sha256(`${PIN_HASH}:nullprint`).
 * The unlock route hashes this with node:crypto; the middleware hashes it
 * with crypto.subtle (Edge runtime).
 */
export const ACCESS_TOKEN_SEED = `${PIN_HASH}:nullprint`;
