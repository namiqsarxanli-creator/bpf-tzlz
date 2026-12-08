import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sendMail } from "@/lib/email";

// A stand-in for Resend that enforces "2 requests per second" like the real team limit,
// answers 429 above it, and refuses a batch that contains a bad address (as Resend does).
let server: http.Server;
const requests: { at: number; size: number; status: number }[] = [];
const delivered: string[] = [];

beforeAll(async () => {
  const stamps: number[] = [];
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const now = Date.now();
      while (stamps.length && now - stamps[0] > 1000) stamps.shift();
      const payload = JSON.parse(body);
      const list = Array.isArray(payload) ? payload : [payload];
      let status = 200;
      if (stamps.length >= 2) status = 429;
      else if (list.some((m) => String(m.to[0]).startsWith("bad"))) status = 422;
      if (status !== 429) stamps.push(now);
      requests.push({ at: now, size: list.length, status });
      if (status === 200) list.forEach((m) => delivered.push(m.to[0]));
      res.writeHead(status, status === 429 ? { "content-type": "application/json", "retry-after": "1" } : { "content-type": "application/json" });
      res.end(JSON.stringify(status === 200 ? { data: list.map((_, i) => ({ id: String(i) })) } : { message: "x" }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.RESEND_API_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.RESEND_API_KEY = "re_test";
  delete process.env.MAIL_TRANSPORT;
});

afterAll(() => server.close());

const mail = (to: string) => ({ to, subject: "Giriş kodunuz", text: "123456", html: "<p>123456</p>" });

describe("sign-in code e-mails under an event-morning rush", () => {
  it("300 codes at once all go out, in a handful of batch requests within the rate", async () => {
    const t0 = Date.now();
    const results = await Promise.allSettled(Array.from({ length: 300 }, (_, i) => sendMail(mail(`p${i}@example.az`))));
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(0);
    expect(new Set(delivered.filter((d) => d.startsWith("p"))).size).toBe(300);
    const ok = requests.filter((r) => r.status === 200);
    expect(ok.length).toBeLessThanOrEqual(6); // batches of up to 100, not 300 requests
    expect(Date.now() - t0).toBeLessThan(10_000);
    // never more than 2 accepted requests inside any 1-second window
    for (const r of ok) expect(ok.filter((o) => o.at >= r.at && o.at - r.at < 1000).length).toBeLessThanOrEqual(2);
  }, 30_000);

  it("one bad address does not sink the rest of its batch", async () => {
    const results = await Promise.allSettled([sendMail(mail("ok1@example.az")), sendMail(mail("bad@example")), sendMail(mail("ok2@example.az"))]);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
    expect(delivered).toContain("ok1@example.az");
    expect(delivered).toContain("ok2@example.az");
  }, 30_000);

  it("the one-by-one fallback after a refused batch keeps the rate too (audit F04)", async () => {
    await new Promise((r) => setTimeout(r, 1100)); // start from a clean 1-second window
    const from = requests.length;
    const results = await Promise.allSettled([
      sendMail(mail("f1@example.az")),
      sendMail(mail("bad2@example")),
      sendMail(mail("f2@example.az")),
      sendMail(mail("f3@example.az")),
    ]);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected", "fulfilled", "fulfilled"]);
    const mine = requests.slice(from);
    expect(mine.filter((r) => r.status === 429)).toHaveLength(0); // never pushed over the limit
    // 2 per second = at least ~500 ms between any two requests, the fallback ones included
    for (let i = 1; i < mine.length; i++) expect(mine[i].at - mine[i - 1].at).toBeGreaterThanOrEqual(450);
  }, 30_000);

  it("one bad address in a big batch costs a few split requests, not one request per mail (audit 5 Dec)", async () => {
    await new Promise((r) => setTimeout(r, 1100));
    const from = requests.length;
    const t0 = Date.now();
    const jobs = Array.from({ length: 63 }, (_, i) => sendMail(mail(`s${i}@example.az`)));
    jobs.splice(20, 0, sendMail(mail("bad3@example")));
    const results = await Promise.allSettled(jobs);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(results[20].status).toBe("rejected");
    const mine = requests.slice(from).filter((r) => r.status !== 429);
    expect(mine.length).toBeLessThanOrEqual(15); // halving: about 2 x log2(64), one-by-one would be 64
    expect(Date.now() - t0).toBeLessThan(20_000);
  }, 40_000);
});
