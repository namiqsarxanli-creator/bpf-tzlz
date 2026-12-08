import "server-only";
import { headers } from "next/headers";

/**
 * The site's own address for QR codes and links people scan. In production it must come from
 * PUBLIC_URL: the Host header is chosen by whoever sends the request, so a QR code built from it
 * could point at someone else's site (security audit, 5 Dec 2026). Development falls back to Host.
 */
export async function publicBaseUrl(): Promise<string> {
  const fixed = process.env.PUBLIC_URL?.trim();
  if (fixed) return fixed.replace(/\/+$/, "");
  if (process.env.NODE_ENV === "production") throw new Error("PUBLIC_URL must be set in production");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}
