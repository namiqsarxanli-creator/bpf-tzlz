import { snapshot, streamsFull, subscribe } from "@/lib/quiz-live";

export const dynamic = "force-dynamic";

/** A stream lives this long, then the browser reconnects (spreads streams over the app processes again). */
const STREAM_MS = 5 * 60_000;

/**
 * The live quiz state as server-sent events. It carries no names and no answer until the
 * host shows it, so it needs no sign-in. ?once=1 answers with one JSON snapshot instead:
 * the fallback for networks that hold streamed responses back.
 */
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("once") === "1") {
    return Response.json({ ...(await snapshot()), serverNow: Date.now() }, { headers: { "Cache-Control": "no-store" } });
  }
  // Too many open streams in this process: the phone follows by snapshots (useQuizLive) and retries later.
  if (streamsFull()) return new Response("busy", { status: 503, headers: { "Retry-After": "15", "Cache-Control": "no-store" } });
  const enc = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        unsubscribe();
        clearInterval(ping);
        clearTimeout(end);
        try {
          controller.close();
        } catch {}
      };
      const unsubscribe = subscribe((chunk) => {
        if (closed) return;
        try {
          controller.enqueue(enc.encode(chunk));
        } catch {
          close();
        }
      });
      // a comment line keeps proxies and phone networks from closing a quiet stream
      const ping = setInterval(() => {
        if (!closed) controller.enqueue(enc.encode(": ping\n\n"));
      }, 15_000);
      const end = setTimeout(close, STREAM_MS);
      req.signal.addEventListener("abort", close);
      controller.enqueue(enc.encode("retry: 2000\n\n"));
      stop = close;
    },
    cancel() {
      stop();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
