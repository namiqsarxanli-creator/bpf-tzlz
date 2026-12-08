"use client";

import { useEffect, useRef, useState } from "react";
import type { QuizPublic } from "@/lib/quiz";

export type LiveState = QuizPublic & { serverNow: number };

/**
 * Follows /quiz/live. If no message arrives for a while (a network that holds streams back),
 * it asks for a snapshot every 2 seconds until the stream speaks again.
 * `offset` = server clock minus this phone's clock, so the countdown matches the server.
 */
export function useQuizLive(): { state: LiveState | null; offset: number } {
  const [state, setState] = useState<LiveState | null>(null);
  const [offset, setOffset] = useState(0);
  const lastAt = useRef(0);

  useEffect(() => {
    let stopped = false;
    const take = (s: LiveState) => {
      lastAt.current = Date.now();
      setOffset(s.serverNow - Date.now());
      setState(s);
    };
    let es: EventSource | null = null;
    let reopen: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      if (stopped) return;
      es = new EventSource("/quiz/live");
      es.onmessage = (e) => {
        try {
          take(JSON.parse(e.data) as LiveState);
        } catch {}
      };
      // A refused stream (503 when the server is full) is not retried by the browser:
      // keep following by snapshots and try the stream again in 15-30 s.
      es.onerror = () => {
        if (es?.readyState === EventSource.CLOSED && !stopped) {
          es.close();
          reopen = setTimeout(open, 15_000 + Math.random() * 15_000);
        }
      };
    };
    open();
    const poll = setInterval(async () => {
      if (stopped || Date.now() - lastAt.current < 6000) return;
      try {
        const r = await fetch("/quiz/live?once=1", { cache: "no-store" });
        if (r.ok && !stopped) take((await r.json()) as LiveState);
      } catch {}
    }, 2000);
    return () => {
      stopped = true;
      es?.close();
      clearTimeout(reopen);
      clearInterval(poll);
    };
  }, []);

  return { state, offset };
}

/** Seconds left on the open question (0 when time is up), ticking 4 times a second. */
export function useSecondsLeft(state: LiveState | null, offset: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (!state?.question || state.status !== "question") return 0;
  const end = state.question.startedAt + state.question.seconds * 1000;
  return Math.max(0, Math.ceil((end - (now + offset)) / 1000));
}

/** Kahoot-style colours and shapes for the (up to) four answers. */
export const ANSWER_STYLES = [
  { bg: "bg-[#e21b3c]", shape: "triangle" },
  { bg: "bg-[#1368ce]", shape: "diamond" },
  { bg: "bg-[#d89e00]", shape: "circle" },
  { bg: "bg-[#26890c]", shape: "square" },
] as const;
