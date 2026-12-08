"use client";

import { useEffect, useRef, useState } from "react";
import { answerQuizAction, joinQuizAction, myQuizAction } from "@/app/quiz/actions";
import type { Dict } from "@/lib/i18n";
import type { Locale } from "@/lib/locale";
import type { QuizMe } from "@/lib/quiz";
import type { QuizText } from "@/db/schema";
import { CountUp } from "./CountUp";
import { Shape } from "./Shape";
import { ANSWER_STYLES, useQuizLive, useSecondsLeft } from "./useQuizLive";

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
/** A sentence with a counting number in place of {n}. */
function withCount(template: string, n: number, from: number) {
  const [a, b = ""] = template.split("{n}");
  return (
    <>
      {a}
      <CountUp value={n} from={from} />
      {b}
    </>
  );
}
const pick = (t: QuizText, locale: Locale) => (locale === "az" ? t.az : t[locale]) || t.az;

/** The attendee's phone during the live quiz. */
export function QuizPlayer({ t, locale }: { t: Dict["quiz"]; locale: Locale }) {
  const { state, offset } = useQuizLive();
  const left = useSecondsLeft(state, offset);
  const [me, setMe] = useState<QuizMe | null>(null);
  const [mine, setMine] = useState<Record<string, number>>({});
  // the question the server said was already closed (an answer that came too late)
  const [closedKey, setClosedKey] = useState("");
  const joinedGame = useRef<string | null>(null);

  const key = state?.gameId ? `${state.gameId}:${state.index}` : "";
  const stateKey = state ? `${state.gameId}:${state.status}:${state.index}` : "";

  // join the current game once, and refresh my score/place whenever the game moves on
  useEffect(() => {
    if (!state?.gameId) return;
    let cancelled = false;
    const gameId = state.gameId;
    const reveal = state.status === "reveal" || state.status === "finished";
    // after a reveal everyone asks at once: spread it over ~1.5 s
    const wait = reveal ? Math.random() * 1500 : 0;
    const timer = setTimeout(async () => {
      const first = joinedGame.current !== gameId && state.status !== "finished";
      if (first) joinedGame.current = gameId;
      const r = first ? await joinQuizAction(gameId) : await myQuizAction();
      if (!cancelled && r) setMe(r);
    }, wait);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateKey]);

  if (!state) return <Panel>{t.connecting}</Panel>;
  if (state.status === "none") return <Panel>{t.waiting}</Panel>;

  const q = state.question;
  const closed = closedKey === key;
  const myChoice = mine[key] ?? (me?.gameId === state.gameId ? me?.choice : null) ?? null;

  async function answer(i: number) {
    if (!state?.gameId || myChoice !== null) return;
    setMine((m) => ({ ...m, [key]: i }));
    const r = await answerQuizAction(state.gameId, state.index, i);
    if ("error" in r && r.error === "closed") setClosedKey(key);
  }

  if (state.status === "lobby") {
    return (
      <Panel>
        <p className="text-lg font-bold text-navy">{t.lobby}</p>
        <p className="mt-2 text-sm text-muted">{fill(t.players, { n: state.players })}</p>
      </Panel>
    );
  }

  if (state.status === "finished") {
    return (
      <div className="space-y-3">
        <Panel>
          <p className="text-lg font-bold text-navy">{t.finished}</p>
        </Panel>
        {me && me.top.length > 0 && (
          <section className="card space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-orange">{t.winners}</h2>
            <ol className="space-y-1.5">
              {me.top.map((w, i) => (
                <li key={i} className="flex items-center gap-3">
                  <span className="text-2xl">{["🥇", "🥈", "🥉"][i]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{w.name}</span>
                    {w.company && <span className="block truncate text-xs text-muted">{w.company}</span>}
                  </span>
                  <span className="text-sm font-bold tabular-nums text-navy">{w.score}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
        {me?.joined && <Result t={t} me={me} title={t.yourResult} />}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm font-semibold text-muted">
        <span>{fill(t.question, { i: state.index + 1, n: state.total })}</span>
        {state.status === "question" && (
          <span className={`rounded-full px-3 py-1 tabular-nums text-white ${left <= 5 ? "bg-orange" : "bg-navy"}`}>{left}</span>
        )}
      </div>
      {q && state.status === "question" && (
        <div className="h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full bg-orange transition-[width] duration-300" style={{ width: `${(left / q.seconds) * 100}%` }} />
        </div>
      )}
      {q && <h1 className="card text-lg font-bold leading-snug text-navy">{pick(q.text, locale)}</h1>}

      {q && state.status === "question" && myChoice === null && left > 0 && !closed && (
        <div className="grid grid-cols-1 gap-2.5">
          {q.options.map((o, i) => (
            <button
              key={i}
              onClick={() => answer(i)}
              className={`${ANSWER_STYLES[i].bg} flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 text-left text-base font-bold text-white shadow-[0_4px_0_rgba(0,0,0,0.25)] active:translate-y-0.5 active:shadow-none`}
            >
              <Shape kind={ANSWER_STYLES[i].shape} className="size-7 shrink-0" />
              <span>{pick(o, locale)}</span>
            </button>
          ))}
        </div>
      )}

      {q && state.status === "question" && (myChoice !== null || left === 0 || closed) && (
        <Panel>
          {myChoice !== null && !closed ? (
            <>
              <span className={`${ANSWER_STYLES[myChoice].bg} mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl text-white`}>
                <Shape kind={ANSWER_STYLES[myChoice].shape} className="size-8" />
              </span>
              <p className="font-semibold text-navy">{t.sent}</p>
            </>
          ) : (
            <p className="font-semibold text-navy">{closed ? t.closed : t.timeUp}</p>
          )}
        </Panel>
      )}

      {q && state.status === "reveal" && (
        <>
          <ul className="space-y-2">
            {q.options.map((o, i) => (
              <li
                key={i}
                className={`flex items-center gap-3 rounded-2xl px-4 py-3 font-semibold text-white ${ANSWER_STYLES[i].bg} ${i === state.correct ? "ring-4 ring-navy/30" : "opacity-35"}`}
              >
                <Shape kind={ANSWER_STYLES[i].shape} className="size-6 shrink-0" />
                <span className="flex-1">{pick(o, locale)}</span>
                {i === state.correct && <span aria-hidden>✓</span>}
                {i === myChoice && <span className="rounded-full bg-white/25 px-2 text-xs">●</span>}
              </li>
            ))}
          </ul>
          {me && me.gameId === state.gameId && (
            <Result
              t={t}
              me={me}
              title={myChoice === null ? t.noAnswer : myChoice === state.correct ? t.correct : t.wrong}
              good={myChoice !== null && myChoice === state.correct}
              points={me.points}
            />
          )}
        </>
      )}
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="card py-8 text-center text-sm text-muted">{children}</div>;
}

function Result({ t, me, title, good, points }: { t: Dict["quiz"]; me: QuizMe; title: string; good?: boolean; points?: number | null }) {
  return (
    <div className={`card text-center ${good === undefined ? "" : good ? "border-green-600 bg-green-50" : "border-red-300 bg-red-50"}`}>
      <p className={`text-xl font-extrabold ${good === undefined ? "text-navy" : good ? "text-green-700" : "text-red-700"}`}>{title}</p>
      {!!points && <p className="mt-1 text-lg font-bold text-green-700">{withCount(t.points, points, 0)}</p>}
      <p className="mt-2 text-sm font-semibold text-ink">{withCount(t.score, me.score, Math.max(0, me.score - (points ?? 0)))}</p>
      {me.rank !== null && <p className="text-sm text-muted">{fill(t.rank, { r: me.rank, all: me.players })}</p>}
    </div>
  );
}
