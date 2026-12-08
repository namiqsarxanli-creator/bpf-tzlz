import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

import { GUESS_MAX, guessKey, reserveGuess, settleGuess } from "@/lib/ratelimit";

describe("password-guess lock (per name + IP)", () => {
  it("parallel attempts beyond the limit are refused before the password is checked", () => {
    const key = guessKey("user", "par@example.az", "203.0.113.50");
    const t = 1_000_000;
    const reserved = Array.from({ length: 10 }, () => reserveGuess(key, t));
    expect(reserved.filter(Boolean)).toHaveLength(GUESS_MAX);
  });

  it("the lock ends after 15 minutes", () => {
    const key = guessKey("staff", "expiry", "203.0.113.51");
    const t = 2_000_000;
    for (let i = 0; i < GUESS_MAX; i++) {
      expect(reserveGuess(key, t)).toBe(true);
      expect(settleGuess(key, false, t)).toBe(i === GUESS_MAX - 1);
    }
    expect(reserveGuess(key, t + 14 * 60_000)).toBe(false);
    expect(reserveGuess(key, t + 31 * 60_000)).toBe(true);
  });

  it("keys differ by kind, name and address", () => {
    expect(new Set([guessKey("user", "a", "1"), guessKey("staff", "a", "1"), guessKey("user", "b", "1"), guessKey("user", "a", "2")]).size).toBe(4);
  });
});
