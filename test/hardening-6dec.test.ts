import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => new Headers({ host: "evil.example", "x-forwarded-proto": "https" }),
}));

import { normaliseEmail } from "@/lib/auth";
import { publicBaseUrl } from "@/lib/public-url";
import { streamsFull, subscribe } from "@/lib/quiz-live";

describe("e-mail addresses (audit 5 Dec: only plain mailbox addresses reach the mail queue)", () => {
  it("accepts ordinary addresses and normalises case", () => {
    for (const ok of ["Jane.Doe@Example.COM", "a.b-c_d+tag@sub.example.az", "o'brien@example.com", "x@xn--80ak6aa92e.com"])
      expect(normaliseEmail(ok)).toBe(ok.trim().toLowerCase());
    expect(normaliseEmail("  user@example.az ")).toBe("user@example.az");
  });

  it("refuses what a provider may reject", () => {
    for (const bad of [
      'bad"<>@x.zz', "a<b>@example.az", "a b@example.az", ".a@example.az", "a.@example.az", "a..b@example.az",
      "a@b@example.az", "a@example", "a@-example.az", "a@example-.az", "a@example.a", "a@exa_mple.az", "a@example.12",
      "a@.example.az", "a@example..az", `${"x".repeat(65)}@example.az`, "ü@example.az", "@example.az", "a@",
    ])
      expect(normaliseEmail(bad), bad).toBeNull();
  });
});

describe("QR links use PUBLIC_URL, never the Host header, in production", () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  it("uses PUBLIC_URL without a trailing slash", async () => {
    process.env.PUBLIC_URL = "https://bpf-tzlz.aiworks.az/";
    expect(await publicBaseUrl()).toBe("https://bpf-tzlz.aiworks.az");
  });

  it("production without PUBLIC_URL fails instead of trusting Host", async () => {
    delete process.env.PUBLIC_URL;
    vi.stubEnv("NODE_ENV", "production");
    await expect(publicBaseUrl()).rejects.toThrow(/PUBLIC_URL/);
    vi.unstubAllEnvs();
  });

  it("development falls back to the Host header", async () => {
    delete process.env.PUBLIC_URL;
    expect(await publicBaseUrl()).toBe("https://evil.example");
  });
});

describe("/quiz/live stream cap", () => {
  it("is full at QUIZ_STREAMS_MAX open streams", () => {
    process.env.QUIZ_STREAMS_MAX = "3";
    const offs = [subscribe(() => {}), subscribe(() => {})];
    expect(streamsFull()).toBe(false);
    offs.push(subscribe(() => {}));
    expect(streamsFull()).toBe(true);
    offs.forEach((off) => off());
    expect(streamsFull()).toBe(false);
    delete process.env.QUIZ_STREAMS_MAX;
  });
});
