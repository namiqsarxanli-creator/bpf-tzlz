import "server-only";
import { logError } from "@/lib/log";
import { publicState, type QuizPublic } from "@/lib/quiz";

/**
 * One loop per app process reads the quiz state and pushes it to every open stream
 * (server-sent events). 500 phones then cost a few small queries a second in total,
 * instead of 500 requests a second if each one asked on its own.
 */
type Listener = (chunk: string) => void;

const TICK_MS = 500;
const HEARTBEAT_MS = 10_000;

type Hub = { listeners: Set<Listener>; last: string; lastState: QuizPublic | null; sentAt: number; timer: ReturnType<typeof setTimeout> | null; busy: boolean };
const g = globalThis as unknown as { __bpfQuizHub?: Hub };
const hub: Hub = (g.__bpfQuizHub ??= { listeners: new Set(), last: "", lastState: null, sentAt: 0, timer: null, busy: false });

export function message(state: QuizPublic): string {
  return `data: ${JSON.stringify({ ...state, serverNow: Date.now() })}\n\n`;
}

async function tick() {
  hub.timer = null;
  if (hub.listeners.size === 0) return;
  if (!hub.busy) {
    hub.busy = true;
    try {
      const state = await publicState();
      const key = JSON.stringify(state);
      if (key !== hub.last || Date.now() - hub.sentAt > HEARTBEAT_MS) {
        hub.last = key;
        hub.lastState = state;
        hub.sentAt = Date.now();
        const chunk = message(state);
        for (const l of hub.listeners) l(chunk);
      }
    } catch (e) {
      logError("quiz live", e);
    } finally {
      hub.busy = false;
    }
  }
  schedule();
}

function schedule() {
  if (!hub.timer && hub.listeners.size > 0) hub.timer = setTimeout(tick, TICK_MS);
}

/** Adds a stream; it gets the latest state at once. Returns the function that removes it. */
export function subscribe(listener: Listener): () => void {
  hub.listeners.add(listener);
  if (hub.lastState) listener(message(hub.lastState));
  else void tick();
  schedule();
  return () => {
    hub.listeners.delete(listener);
  };
}

/** After a host button: tell everyone now rather than at the next tick. */
export function nudge() {
  if (hub.timer) clearTimeout(hub.timer);
  hub.timer = null;
  void tick();
}

export function listenerCount(): number {
  return hub.listeners.size;
}

/**
 * Open streams allowed per app process (QUIZ_STREAMS_MAX, default 1500). Past it a phone is
 * answered 503 and follows the quiz through ?once=1 snapshots instead, so a flood of idle
 * streams cannot use up the process's sockets and memory (security audit, 5 Dec 2026).
 */
export function streamsFull(): boolean {
  const n = Number(process.env.QUIZ_STREAMS_MAX);
  const max = Number.isInteger(n) && n > 0 ? n : 1500;
  return hub.listeners.size >= max;
}

/**
 * The state for ?once=1: one database read per TICK_MS per process, shared by every caller,
 * however many phones (or anyone else) ask at once.
 */
let snap: { at: number; state: Promise<QuizPublic> } | null = null;
export function snapshot(): Promise<QuizPublic> {
  const now = Date.now();
  if (!snap || now - snap.at >= TICK_MS) {
    const state = publicState();
    snap = { at: now, state };
    state.catch(() => {
      if (snap?.state === state) snap = null;
    });
  }
  return snap.state;
}
