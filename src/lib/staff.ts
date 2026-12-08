import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import { staffAccounts, staffSessions, type StaffAccount } from "@/db/schema";
import { checkPassword, hashPassword } from "./auth";
import { GUESS_MAX, guessKey, reserveGuess, settleGuess } from "./ratelimit";

/**
 * FACEMARK's organiser panel has its own entrance (/facemark/login), its own accounts and
 * its own session cookie, scoped to /facemark: an attendee session never opens the panel,
 * and the panel's cookie is never sent to attendee pages.
 */
export const STAFF_COOKIE = "bpf_staff";
const STAFF_COOKIE_PATH = "/facemark";
const SESSION_HOURS = 12;

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const normaliseLogin = (s: string) => s.trim().toLowerCase().slice(0, 120);

export type StaffLoginResult = { ok: true; staffId: string; passwordHash: string } | { ok: false; reason: "invalid" | "locked" };

/**
 * Same answer for an unknown login and a wrong password. 5 wrong passwords lock that login for
 * 15 minutes from that client address only (reserveGuess), the same for logins that do not exist,
 * so the lock neither reveals logins nor keeps an organiser out from another device.
 */
export async function loginStaff(loginRaw: string, password: string, ip = "direct"): Promise<StaffLoginResult> {
  const login = normaliseLogin(loginRaw);
  const key = guessKey("staff", login, ip);
  if (!reserveGuess(key)) return { ok: false, reason: "locked" };
  const db = await getDb();
  const [s] = await db.select().from(staffAccounts).where(eq(staffAccounts.login, login));
  let ok = false;
  if (!s) await hashPassword(password); // same cost either way
  else ok = await checkPassword(password, s.passwordHash);
  const locked = settleGuess(key, ok);
  if (ok && s) {
    await db.update(staffAccounts).set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(staffAccounts.id, s.id));
    return { ok: true, staffId: s.id, passwordHash: s.passwordHash };
  }
  if (locked) console.warn(`[staff-login] login locked for 15 min from ${ip} after ${GUESS_MAX} wrong passwords`);
  return { ok: false, reason: locked ? "locked" : "invalid" };
}

/**
 * `passwordHash`: the hash the sign-in was checked against. The account row is locked and compared
 * again, so a sign-in racing a password change (scripts/staff.mjs) cannot leave a live session.
 * Returns false, and sets no cookie, when it changed in between.
 */
export async function createStaffSession(staffId: string, passwordHash?: string): Promise<boolean> {
  const db = await getDb();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3_600_000);
  const created = await db.transaction(async (tx) => {
    if (passwordHash !== undefined) {
      const [row] = await tx.select({ hash: staffAccounts.passwordHash }).from(staffAccounts).where(eq(staffAccounts.id, staffId)).for("update");
      if (!row || row.hash !== passwordHash) return false;
    }
    await tx.insert(staffSessions).values({ tokenHash: hashToken(token), staffId, expiresAt });
    return true;
  });
  if (!created) return false;
  (await cookies()).set(STAFF_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: STAFF_COOKIE_PATH,
    expires: expiresAt,
  });
  return true;
}

export async function destroyStaffSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(STAFF_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(staffSessions).where(eq(staffSessions.tokenHash, hashToken(token)));
  }
  jar.set(STAFF_COOKIE, "", { path: STAFF_COOKIE_PATH, maxAge: 0 });
}

export type CurrentStaff = Pick<StaffAccount, "id" | "login" | "name" | "role">;

export const getCurrentStaff = cache(async (): Promise<CurrentStaff | null> => {
  const token = (await cookies()).get(STAFF_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db
    .select({ id: staffAccounts.id, login: staffAccounts.login, name: staffAccounts.name, role: staffAccounts.role })
    .from(staffSessions)
    .innerJoin(staffAccounts, eq(staffAccounts.id, staffSessions.staffId))
    .where(and(eq(staffSessions.tokenHash, hashToken(token)), gt(staffSessions.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
});

/** Every FACEMARK page and action starts here. */
export async function requireStaff(next = "/facemark"): Promise<CurrentStaff> {
  const staff = await getCurrentStaff();
  if (!staff) redirect(`/facemark/login?next=${encodeURIComponent(next)}`);
  return staff;
}
