"use client";

import { useEffect, useState } from "react";
import { quizScreenAction } from "@/app/facemark/quiz/actions";
import { CountUp } from "./CountUp";
import { HostControls, statusLine } from "./HostControls";
import { Shape } from "./Shape";
import { ANSWER_STYLES, useQuizLive, useSecondsLeft } from "./useQuizLive";

type Extra = Awaited<ReturnType<typeof quizScreenAction>>;

/**
 * The big screen in the hall: covers the whole window (projector / TV). Azerbaijani first,
 * English underneath. The host's buttons sit at the bottom; a clicker's "next" works too.
 */
export function QuizScreen({ qrSvg, joinUrl }: { qrSvg: string; joinUrl: string }) {
  const { state, offset } = useQuizLive();
  const left = useSecondsLeft(state, offset);
  const [extra, setExtra] = useState<Extra>({ names: [], top: [] });
  const stateKey = state ? `${state.gameId}:${state.status}:${state.index}` : "";

  // names while the lobby fills up (every 2 s); the leaderboard once per answer
  useEffect(() => {
    if (!state || state.status === "none" || state.status === "question") return;
    let stop = false;
    const load = async () => {
      try {
        const r = await quizScreenAction();
        if (!stop) setExtra(r);
      } catch {}
    };
    void load();
    const t = state.status === "lobby" ? setInterval(load, 2000) : null;
    return () => {
      stop = true;
      if (t) clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateKey]);

  // the scores of the last leaderboard shown: the next one counts up from them
  // (rows mount fresh after each question, and only read `from` when they mount)
  const [prev, setPrev] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    if (extra.top.length === 0) return;
    const t = setTimeout(() => setPrev(new Map(extra.top.map((p) => [p.name + "|" + p.company, p.score]))), 0);
    return () => clearTimeout(t);
  }, [extra]);
  const q = state?.question;
  const counts = state?.counts ?? [];
  const most = Math.max(1, ...counts);

  return (
    <div className="brand-gradient fixed inset-0 z-50 flex flex-col overflow-hidden text-white">
      <header className="flex items-center justify-between px-[3vw] pt-[2vh] text-[1.6vw] font-semibold opacity-85">
        <span>BPF &amp; TZLZ 2026 · Viktorina</span>
        {state && state.status !== "none" && state.total > 0 && state.index >= 0 && state.status !== "finished" && state.status !== "lobby" && (
          <span>
            Sual {state.index + 1} / {state.total}
          </span>
        )}
      </header>

      <main className="flex min-h-0 flex-1 flex-col px-[3vw] py-[2vh]">
        {(!state || state.status === "none") && (
          <Centered>
            <h1 className="text-[5vw] font-extrabold">Viktorina tezliklə başlayır</h1>
            <Join qrSvg={qrSvg} joinUrl={joinUrl} />
          </Centered>
        )}

        {state?.status === "lobby" && (
          <div className="grid flex-1 grid-cols-[auto_1fr] items-center gap-[4vw]">
            <Join qrSvg={qrSvg} joinUrl={joinUrl} big />
            <div className="min-w-0 space-y-[2vh]">
              <h1 className="text-[4.2vw] font-extrabold leading-tight">Telefonla qoşulun!</h1>
              <p className="text-[1.8vw] opacity-80">Join on your phone · QR kodu skan edin və tətbiqə daxil olun</p>
              <p className="text-[3vw] font-bold tabular-nums text-[#FFB48A]">{state.players} iştirakçı</p>
              <ul className="flex max-h-[38vh] flex-wrap gap-[0.8vw] overflow-hidden">
                {extra.names.map((n, i) => (
                  <li key={`${n}-${i}`} className="rounded-full bg-white/15 px-[1.2vw] py-[0.5vh] text-[1.5vw] font-semibold">
                    {n}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {q && (state?.status === "question" || state?.status === "reveal") && (
          <div className="flex min-h-0 flex-1 flex-col gap-[2.5vh]">
            <div className="rounded-[1.5vw] bg-white px-[2.5vw] py-[2.5vh] text-center text-navy shadow-xl">
              <h1 className="text-[3.2vw] font-extrabold leading-tight">{q.text.az}</h1>
              {q.text.en && <p className="mt-[0.8vh] text-[1.7vw] text-muted">{q.text.en}</p>}
            </div>

            <div className="flex items-center justify-between text-[2vw] font-bold">
              {state.status === "question" ? (
                <span className={`flex size-[8vw] items-center justify-center rounded-full text-[4vw] tabular-nums ${left <= 5 ? "bg-orange" : "bg-white/15"}`}>{left}</span>
              ) : (
                <span className="text-[2.2vw] text-[#FFB48A]">Düzgün cavab</span>
              )}
              <span className="text-right">
                <span className="block text-[3.2vw] tabular-nums">{state.answered}</span>
                <span className="block text-[1.4vw] font-semibold opacity-80">cavab · answers</span>
              </span>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-2 gap-[1.2vw]">
              {q.options.map((o, i) => {
                const right = state.status === "reveal" && i === state.correct;
                const dim = state.status === "reveal" && i !== state.correct;
                return (
                  <div
                    key={i}
                    className={`${ANSWER_STYLES[i].bg} relative flex items-center gap-[1.5vw] overflow-hidden rounded-[1.2vw] px-[2vw] py-[1.5vh] shadow-lg transition-opacity ${dim ? "opacity-30" : ""} ${right ? "ring-[0.5vw] ring-white" : ""}`}
                  >
                    <Shape kind={ANSWER_STYLES[i].shape} className="size-[3.5vw] shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[2.3vw] font-bold leading-tight">{o.az}</span>
                      {o.en && <span className="block text-[1.4vw] opacity-85">{o.en}</span>}
                    </span>
                    {state.status === "reveal" && (
                      <span className="flex shrink-0 flex-col items-end">
                        <span className="text-[2.6vw] font-extrabold tabular-nums">{counts[i] ?? 0}</span>
                        <span className="mt-[0.5vh] h-[0.8vh] rounded-full bg-white/80" style={{ width: `${((counts[i] ?? 0) / most) * 8}vw` }} />
                      </span>
                    )}
                    {right && <span className="absolute right-[1vw] top-[1vh] text-[2vw]">✓</span>}
                  </div>
                );
              })}
            </div>

            {state.status === "reveal" && extra.top.length > 0 && <Leaders top={extra.top.slice(0, 5)} prev={prev} compact />}
          </div>
        )}

        {state?.status === "finished" && (
          <div className="flex flex-1 flex-col items-center justify-center gap-[3vh]">
            <h1 className="text-[4.5vw] font-extrabold">Qaliblər · Winners</h1>
            <div className="flex items-end justify-center gap-[2vw]">
              {[1, 0, 2].map((i) =>
                extra.top[i] ? (
                  <div key={i} className="flex w-[20vw] flex-col items-center text-center">
                    <span className="text-[5vw]">{["🥇", "🥈", "🥉"][i]}</span>
                    <span className="line-clamp-2 text-[2vw] font-bold">{extra.top[i].name}</span>
                    {extra.top[i].company && <span className="line-clamp-1 text-[1.3vw] opacity-80">{extra.top[i].company}</span>}
                    <div
                      className={`mt-[1vh] flex w-full items-start justify-center rounded-t-[1vw] pt-[1vh] text-[2.4vw] font-extrabold tabular-nums ${i === 0 ? "h-[22vh] bg-[#d89e00]" : i === 1 ? "h-[16vh] bg-white/30" : "h-[12vh] bg-orange/80"}`}
                    >
                      <CountUp value={extra.top[i].score} from={0} ms={1800} />
                    </div>
                  </div>
                ) : null,
              )}
            </div>
            {extra.top.length > 3 && <Leaders top={extra.top.slice(3, 10)} start={4} prev={prev} compact />}
          </div>
        )}
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-3 bg-black/25 px-[3vw] py-2 text-sm">
        <span className="opacity-80">{statusLine(state, left)}</span>
        <HostControls state={state} left={left} keys dark />
      </footer>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-[4vh] text-center">{children}</div>;
}

function Join({ qrSvg, joinUrl, big = false }: { qrSvg: string; joinUrl: string; big?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-[1.5vh]">
      <div className={`rounded-[1.5vw] bg-white p-[1vw] ${big ? "w-[30vw]" : "w-[20vw]"}`} dangerouslySetInnerHTML={{ __html: qrSvg }} />
      <span className="text-[1.8vw] font-bold">{joinUrl.replace(/^https?:\/\//, "")}</span>
    </div>
  );
}

function Leaders({ top, start = 1, prev, compact = false }: { top: Extra["top"]; start?: number; prev: Map<string, number>; compact?: boolean }) {
  return (
    <ol className={`mx-auto grid w-full max-w-[70vw] gap-[0.6vh] ${compact ? "text-[1.6vw]" : "text-[2vw]"}`}>
      {top.map((p, i) => (
        <li key={p.name + "|" + p.company} className="flex items-center gap-[1.5vw] rounded-[0.8vw] bg-white/12 px-[1.5vw] py-[0.6vh]">
          <span className="w-[3vw] font-extrabold tabular-nums text-[#FFB48A]">{start + i}</span>
          <span className="min-w-0 flex-1 truncate font-semibold">
            {p.name}
            {p.company && <span className="font-normal opacity-70"> · {p.company}</span>}
          </span>
          <CountUp value={p.score} from={prev.get(p.name + "|" + p.company) ?? 0} className="font-extrabold" />
        </li>
      ))}
    </ol>
  );
}
