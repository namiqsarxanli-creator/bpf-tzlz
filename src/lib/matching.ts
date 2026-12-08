import { roleAffinity } from "./taxonomy";

export type MatchProfile = {
  id: string;
  role: string;
  company: string;
  email: string;
  seeking: string[];
  offering: string[];
  interests: string[];
  agenda: string[];
};

export type Reason =
  | { kind: "role"; a: string; b: string }
  | { kind: "offers"; code: string } // they offer what I seek
  | { kind: "seeks"; code: string } // they seek what I offer
  | { kind: "interest"; code: string }
  | { kind: "session"; id: string };

export type Match = { score: number; reasons: Reason[] };

export const MIN_SCORE = 20;

function normCompany(s: string): string {
  return s
    .toLowerCase()
    .replace(/["“”'«»]/g, "")
    .replace(/\b(mmc|llc|ltd|asc|qsc|ojsc|inc|co)\b\.?/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Personal mailbox providers: sharing one says nothing about the employer. Common in Azerbaijan included. */
export const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "outlook.com", "hotmail.com", "live.com", "msn.com",
  "icloud.com", "me.com", "aol.com", "proton.me", "protonmail.com", "gmx.com", "gmx.net", "zoho.com",
  "mail.ru", "list.ru", "inbox.ru", "bk.ru", "internet.ru", "yandex.ru", "yandex.com", "ya.ru", "rambler.ru",
  "box.az", "mail.az", "rambler.az",
]);

/** Same organisation: suggestions are for meeting new people, not colleagues. */
export function sameOrganisation(a: MatchProfile, b: MatchProfile): boolean {
  const ca = normCompany(a.company);
  if (ca && ca === normCompany(b.company)) return true;
  const da = a.email.split("@")[1]?.toLowerCase();
  const db = b.email.split("@")[1]?.toLowerCase();
  return !!da && da === db && !FREE_MAIL.has(da);
}

/**
 * Deterministic 0-100 score of how useful a meeting between `me` and `other` is:
 * role affinity (<=30) + complementary needs (<=40) + shared interests (<=20) +
 * shared programme sessions (<=10).
 */
export function score(me: MatchProfile, other: MatchProfile): Match {
  const reasons: Reason[] = [];
  let total = 0;

  const role = roleAffinity(me.role, other.role);
  if (role > 0) {
    total += role;
    reasons.push({ kind: "role", a: me.role, b: other.role });
  }

  let needs = 0;
  for (const code of me.seeking) {
    if (other.offering.includes(code)) {
      needs += 20;
      reasons.push({ kind: "offers", code });
    }
  }
  for (const code of me.offering) {
    if (other.seeking.includes(code)) {
      needs += 15;
      reasons.push({ kind: "seeks", code });
    }
  }
  total += Math.min(needs, 40);

  let shared = 0;
  for (const code of me.interests) {
    if (other.interests.includes(code)) {
      shared += 5;
      reasons.push({ kind: "interest", code });
    }
  }
  total += Math.min(shared, 20);

  let sessions = 0;
  for (const id of me.agenda) {
    if (other.agenda.includes(id)) {
      sessions += 5;
      reasons.push({ kind: "session", id });
    }
  }
  total += Math.min(sessions, 10);

  return { score: Math.min(total, 100), reasons };
}

export function rank(
  me: MatchProfile,
  candidates: MatchProfile[],
  excluded: Set<string>,
  limit = 20,
): Array<{ id: string } & Match> {
  return candidates
    .filter((c) => c.id !== me.id && !excluded.has(c.id) && !sameOrganisation(me, c))
    .map((c) => ({ id: c.id, ...score(me, c) }))
    .filter((m) => m.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit);
}
