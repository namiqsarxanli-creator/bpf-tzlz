import { isUuid } from "./ids";

/** A bounded cursor, carrying the last row's sort key and UUID. */
export function encodeCursor(sortKey: string, id: string): string {
  return Buffer.from(JSON.stringify([sortKey, id])).toString("base64url");
}

export function decodeCursor(raw?: string): [string, string] | null {
  if (!raw || raw.length > 2048) return null;
  try {
    const parts: unknown = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (!Array.isArray(parts) || parts.length !== 2 || typeof parts[0] !== "string" ||
      parts[0].length > 200 || parts[0].includes("\0") || typeof parts[1] !== "string" || !isUuid(parts[1])) return null;
    return [parts[0], parts[1]];
  } catch {
    return null;
  }
}
