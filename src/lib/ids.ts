/**
 * Record ids are UUIDs. Anything else coming from a URL or a form is rejected before it reaches
 * the database (PostgreSQL would throw "invalid input syntax for type uuid" instead of finding nothing).
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v);
}

/** The QR card token: 16 random bytes, base64url (22 characters); a little slack for older tokens. */
export function isCardToken(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{10,64}$/.test(v);
}
