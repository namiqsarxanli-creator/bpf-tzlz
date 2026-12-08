import { beforeAll, describe, expect, it, vi } from "vitest";

// A tiny cookie jar, so sessions can be created and read back like in a browser.
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o?: { maxAge?: number }) => (o?.maxAge === 0 || v === "" ? jar.delete(k) : jar.set(k, v)),
    delete: (k: string) => jar.delete(k),
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));

import { getDb } from "@/db";
import { staffAccounts } from "@/db/schema";
import { createSession, hashPassword, requestOtp, verifyOtp } from "@/lib/auth";
import { createStaffSession, destroyStaffSession, getCurrentStaff, loginStaff, requireStaff, STAFF_COOKIE } from "@/lib/staff";

async function addStaff(login: string, password: string) {
  const db = await getDb();
  const [s] = await db.insert(staffAccounts).values({ login, name: "FACEMARK", passwordHash: await hashPassword(password) }).returning();
  return s.id;
}

beforeAll(async () => {
  await getDb();
});

describe("FACEMARK panel sign-in", () => {
  it("username and password open the panel; the login is not case-sensitive", async () => {
    const id = await addStaff("facemark", "Panel-parol-2026");
    expect(await loginStaff("FaceMark ", "Panel-parol-2026")).toMatchObject({ ok: true, staffId: id });
    expect(await loginStaff("facemark", "wrong-password")).toEqual({ ok: false, reason: "invalid" });
    expect(await loginStaff("nobody", "Panel-parol-2026")).toEqual({ ok: false, reason: "invalid" });
  });

  it("5 wrong passwords lock the account, even for the right one", async () => {
    await addStaff("lockme", "Right-password-1");
    for (let i = 0; i < 4; i++) expect((await loginStaff("lockme", "nope")).ok).toBe(false);
    expect(await loginStaff("lockme", "nope")).toEqual({ ok: false, reason: "locked" });
    expect(await loginStaff("lockme", "Right-password-1")).toEqual({ ok: false, reason: "locked" });
    // an unknown login gets exactly the same answers, so the lock reveals nothing
    for (let i = 0; i < 4; i++) expect(await loginStaff("no-such-login", "nope")).toEqual({ ok: false, reason: "invalid" });
    expect(await loginStaff("no-such-login", "nope")).toEqual({ ok: false, reason: "locked" });
    // the organiser on another device still gets in
    expect((await loginStaff("lockme", "Right-password-1", "198.51.100.20")).ok).toBe(true);
  });

  it("a panel session works only with its own cookie; an attendee session does not open the panel", async () => {
    jar.clear();
    // an attendee signed in: the panel still asks for its own sign-in
    const r = await requestOtp("attendee@panel.az");
    if (!r.ok) throw new Error();
    const v = await verifyOtp("attendee@panel.az", r.code);
    if (!v.ok) throw new Error();
    await createSession(v.userId);
    expect(await getCurrentStaff()).toBeNull();
    await expect(requireStaff("/facemark/program")).rejects.toThrow("REDIRECT /facemark/login?next=%2Ffacemark%2Fprogram");

    const id = await addStaff("organiser2", "Organiser-pass-1");
    await createStaffSession(id);
    expect(jar.has(STAFF_COOKIE)).toBe(true);
    const staff = await requireStaff();
    expect(staff).toMatchObject({ id, login: "organiser2", role: "organiser" });
    expect(staff).not.toHaveProperty("passwordHash");

    await destroyStaffSession();
    expect(jar.has(STAFF_COOKIE)).toBe(false);
  });
});
