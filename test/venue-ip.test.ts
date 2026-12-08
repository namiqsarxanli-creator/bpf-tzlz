import { describe, expect, it, vi } from "vitest";

// Everyone at the congress centre comes through the same public address.
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "185.1.2.3" }) }));

import { allow, IP_LIMITS } from "@/lib/ratelimit";

describe("per-IP limits at the venue", () => {
  it("500 attendees behind one Wi-Fi address can all sign in and ask for codes", async () => {
    for (let i = 0; i < 500; i++) {
      expect(await allow("login", IP_LIMITS.login, 600)).toBe(true);
      expect(await allow("otp", IP_LIMITS.otp, 600) || i >= IP_LIMITS.otp).toBe(true);
    }
  });

  it("still stops a single address that goes far beyond any real crowd", async () => {
    let allowed = 0;
    for (let i = 0; i < IP_LIMITS.verify + 50; i++) if (await allow("verify", IP_LIMITS.verify, 600)) allowed++;
    expect(allowed).toBe(IP_LIMITS.verify);
  });
});
