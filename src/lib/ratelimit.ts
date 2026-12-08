import "server-only";
import { headers } from "next/headers";

/**
 * Small in-process fixed-window limiter (one app instance). Key = action + client IP.
 * It is a first line only: the limits that matter (codes per e-mail, meeting requests per day)
 * are kept in the database per account; password guesses are limited per name + IP below.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Per-IP ceilings, sized for the venue: every attendee on the congress centre Wi-Fi reaches us
 * from ONE public address, so 500 people signing in at 09:00 must fit under one IP's limit
 * (the first version allowed 20 sign-ins per 10 minutes per IP and would have shut the venue out).
 * Abuse is stopped per account: 5 wrong passwords lock that name for that address (reserveGuess),
 * 3 codes per e-mail per 10 minutes, 5 tries per code, 5 feedback messages per person per hour.
 */
const envLimit = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

/**
 * Sized for 500+ attendees on one venue IP, with room for retries: everyone's first sign-in
 * (a code) can happen in the same 10 minutes at 09:00, some twice. Each can be raised on the
 * server without a rebuild (IP_LIMIT_LOGIN / _OTP / _VERIFY / _FEEDBACK in .env.production).
 */
export const IP_LIMITS = {
  login: envLimit("IP_LIMIT_LOGIN", 2000), // per 10 min
  otp: envLimit("IP_LIMIT_OTP", 1500), // per 10 min; each e-mail is still limited to 3 codes
  verify: envLimit("IP_LIMIT_VERIFY", 3000), // per 10 min; each code is still limited to 5 tries
  feedback: envLimit("IP_LIMIT_FEEDBACK", 600), // per hour; each person is still limited to 5
} as const;

/**
 * Trust boundary. The app is reached only through TRUSTED_PROXY_HOPS reverse proxies
 * (default 1: Caddy), each of which appends the address it saw to X-Forwarded-For.
 * Everything to the left of those entries was written by the client and can be anything,
 * so the client address is the entry `hops` places from the right; never the left-most one.
 * X-Real-IP is not used: a client can send it too. The app port must not be reachable
 * from outside without the proxy (see README, "Deploy").
 */
export function ipFromForwarded(xff: string | null, hops: number): string {
  if (hops <= 0 || !xff) return "direct";
  const parts = xff.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return "direct";
  // Fewer entries than proxies: the request did not come through all of them; use what the nearest one saw.
  return parts[Math.max(0, parts.length - hops)];
}

function trustedHops(): number {
  const n = Number(process.env.TRUSTED_PROXY_HOPS ?? 1);
  return Number.isInteger(n) && n >= 0 && n <= 5 ? n : 1;
}

export async function clientIp(): Promise<string> {
  return ipFromForwarded((await headers()).get("x-forwarded-for"), trustedHops());
}

/**
 * Password-guess lock, per (sign-in name, client IP), kept in this process. Five wrong passwords
 * for one name from one address stop that address from trying that name for 15 minutes.
 * Names that do not exist are counted the same way, so the "locked" answer says nothing about
 * which accounts exist, and nobody can lock the owner out from another address
 * (security audit, 5 Dec 2026: the old account-wide lock did both).
 * An attempt is reserved BEFORE the password is checked, so parallel guesses cannot slip past.
 */
export const GUESS_MAX = 5;
const GUESS_WINDOW_MS = 15 * 60_000;
const guesses = new Map<string, { count: number; resetAt: number; lockedUntil: number }>();

export const guessKey = (kind: "user" | "staff", name: string, ip: string) => `${kind}:${name}:${ip}`;

/** Reserves one password attempt. false: this name is locked for this address; do not check the password. */
export function reserveGuess(key: string, now = Date.now()): boolean {
  let g = guesses.get(key);
  if (g && g.lockedUntil > now) return false;
  if (!g || g.resetAt <= now) {
    g = { count: 0, resetAt: now + GUESS_WINDOW_MS, lockedUntil: 0 };
    guesses.set(key, g);
    if (guesses.size > 50_000) for (const [k, v] of guesses) if (v.resetAt <= now && v.lockedUntil <= now) guesses.delete(k);
  }
  if (g.count >= GUESS_MAX) {
    g.lockedUntil = now + GUESS_WINDOW_MS;
    return false;
  }
  g.count += 1;
  return true;
}

/** After a reserved attempt: a right password clears the count; the 5th wrong one starts the lock. true = now locked. */
export function settleGuess(key: string, ok: boolean, now = Date.now()): boolean {
  const g = guesses.get(key);
  if (!g) return false;
  if (ok) {
    guesses.delete(key);
    return false;
  }
  if (g.count >= GUESS_MAX) g.lockedUntil = Math.max(g.lockedUntil, now + GUESS_WINDOW_MS);
  return g.lockedUntil > now;
}

/** Tests only. */
export function resetGuesses(): void {
  guesses.clear();
}

export async function allow(action: string, limit: number, windowSec: number): Promise<boolean> {
  const key = `${action}:${await clientIp()}`;
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    if (buckets.size > 50_000) for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
    return true;
  }
  b.count += 1;
  return b.count <= limit;
}
