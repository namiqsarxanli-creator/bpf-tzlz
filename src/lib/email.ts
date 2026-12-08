import "server-only";
import { randomUUID } from "node:crypto";
import type { Locale } from "./locale";

type Mail = { to: string; subject: string; text: string; html: string };

/**
 * Sends through Resend when RESEND_API_KEY is set. Without a key the mail is logged:
 * always in development, and in a production build only with MAIL_TRANSPORT=log
 * (local testing), so a misconfigured server never silently drops sign-in codes.
 *
 * Event morning: hundreds of people ask for a code at once, and Resend allows about
 * 2 API requests per second per team. So mails are not sent one request each: they wait
 * in a short queue and go out together through Resend's batch endpoint (up to 100 per
 * request), never faster than MAIL_RATE_PER_SEC requests per second (default 2; with
 * several app instances split it between them). A 429 or a 5xx is retried. The caller
 * still waits for its own mail, so the sign-in form can say when sending really failed.
 */
export async function sendMail(mail: Mail): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key || process.env.MAIL_TRANSPORT === "log") {
    if (process.env.NODE_ENV === "production" && process.env.MAIL_TRANSPORT !== "log") throw new Error("RESEND_API_KEY is not set");
    console.info(`[mail:dev] to=${mail.to} subject=${mail.subject}\n${mail.text}`);
    return;
  }
  return new Promise<void>((resolve, reject) => {
    const job: Job = { mail, resolve, reject, settled: false };
    queue.push(job);
    // Never leave a person waiting forever: the form then offers to send the code again.
    setTimeout(() => settle(job, new Error("mail queue timed out")), MAX_WAIT_MS).unref?.();
    pump();
  });
}

type Job = { mail: Mail; resolve: () => void; reject: (e: Error) => void; settled: boolean };
const BATCH_MAX = 100;
const MAX_WAIT_MS = 60_000;
const queue: Job[] = [];
let pumping = false;
let nextSlot = 0; // earliest time the next API request may start

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const apiBase = () => process.env.RESEND_API_URL ?? "https://api.resend.com";
const ratePerSec = () => Math.max(0.2, Number(process.env.MAIL_RATE_PER_SEC ?? 2) || 2);

function settle(job: Job, err?: Error) {
  if (job.settled) return;
  job.settled = true;
  if (err) job.reject(err);
  else job.resolve();
}

/** One batch at a time; each request carries everything that is waiting. Spacing is done in post(). */
async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    while (queue.length) {
      const batch = queue.splice(0, BATCH_MAX).filter((j) => !j.settled);
      if (!batch.length) continue;
      await sendBatch(batch);
    }
  } finally {
    pumping = false;
    if (queue.length) pump();
  }
}

/** Push the next request back, e.g. after a 429 with Retry-After. */
function backOff(ms: number) {
  nextSlot = Math.max(nextSlot, Date.now() + ms);
}

/**
 * EVERY request to the provider goes through here, so the rate holds for first tries, retries
 * and the one-by-one fallback alike: wait for the slot, then reserve the next one before sending.
 * The idempotency key stays the same across retries of one batch, so a request whose answer was
 * lost cannot deliver the same codes twice.
 */
async function post(path: string, body: unknown, idempotencyKey: string): Promise<Response> {
  const wait = nextSlot - Date.now();
  if (wait > 0) await sleep(wait);
  // 10% margin: requests sent exactly at the limit can still land too close together at the provider
  nextSlot = Date.now() + 1100 / ratePerSec();
  return fetch(apiBase() + path, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
}

const toPayload = (m: Mail) => ({
  from: process.env.MAIL_FROM ?? "BPF & TZLZ <no-reply@example.com>",
  to: [m.to],
  subject: m.subject,
  text: m.text,
  html: m.html,
});

async function sendBatch(batch: Job[]) {
  const key = randomUUID();
  for (let attempt = 1; attempt <= 6; attempt++) {
    const live = batch.filter((j) => !j.settled);
    if (!live.length) return;
    let res: Response | null = null;
    try {
      res =
        live.length === 1
          ? await post("/emails", toPayload(live[0].mail), `${key}-${live.length}`)
          : await post("/emails/batch", live.map((j) => toPayload(j.mail)), `${key}-${live.length}`);
    } catch {
      res = null; // network trouble: retry below
    }
    if (res?.ok) {
      live.forEach((j) => settle(j));
      return;
    }
    const status = res?.status ?? 0;
    if (status === 429 || status >= 500 || status === 0) {
      // Over the limit or a provider hiccup: wait (Retry-After when given) and send the same batch again.
      const after = Number(res?.headers.get("retry-after") ?? "");
      backOff(Number.isFinite(after) && after > 0 ? after * 1000 : 400 * attempt);
      continue;
    }
    if (live.length > 1) {
      // A batch is refused as a whole when one address is bad. Split it in halves and send each
      // (still through post(), so at the rate) until the bad address is alone: one bad address
      // in 100 costs about 14 requests instead of 100 one-by-one, so nobody else's code waits
      // past MAX_WAIT_MS (security audit, 5 Dec 2026: the one-by-one fallback stalled the queue).
      const mid = Math.ceil(live.length / 2);
      await sendBatch(live.slice(0, mid));
      await sendBatch(live.slice(mid));
      return;
    }
    live.forEach((j) => settle(j, new Error(`mail provider answered ${status}`)));
    return;
  }
  batch.forEach((j) => settle(j, new Error("mail provider kept refusing")));
}

const OTP_TEXT: Record<Locale, { subject: string; line: string; ignore: string }> = {
  az: {
    subject: "Giriş kodunuz: {code}",
    line: "Beynəlxalq Pərakəndə Forumu & Təchizat Zənciri Liderləri Zirvəsi tətbiqinə giriş kodunuz: {code}. Kod 10 dəqiqə etibarlıdır.",
    ignore: "Bu sorğunu siz göndərməmisinizsə, məktuba fikir verməyin.",
  },
  en: {
    subject: "Your sign-in code: {code}",
    line: "Your sign-in code for the International Retail Forum & Supply Chain Leaders Summit app: {code}. It is valid for 10 minutes.",
    ignore: "If you did not ask for it, ignore this e-mail.",
  },
  ru: {
    subject: "Ваш код для входа: {code}",
    line: "Ваш код для входа в приложение Международного форума розничной торговли и Саммита лидеров цепочек поставок: {code}. Код действует 10 минут.",
    ignore: "Если вы не запрашивали код, просто проигнорируйте это письмо.",
  },
};

export function otpMail(code: string, locale: Locale): Omit<Mail, "to"> {
  const txt = OTP_TEXT[locale];
  const subject = txt.subject.replace("{code}", code);
  const line = txt.line.replace("{code}", code);
  const ignore = txt.ignore;
  return {
    subject,
    text: `${line}\n\n${ignore}`,
    html: `<p style="font-family:sans-serif;font-size:15px">${line}</p><p style="font-family:sans-serif;font-size:32px;font-weight:700;letter-spacing:6px">${code}</p><p style="font-family:sans-serif;color:#666;font-size:13px">${ignore}</p>`,
  };
}
