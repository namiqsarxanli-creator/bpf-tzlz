"use client";

import { useEffect, useState } from "react";
import { hostQuizAction, openQuizGameAction } from "@/app/facemark/quiz/actions";
import type { LiveState } from "./useQuizLive";

/**
 * The host's buttons, in the panel and on the big screen. With `keys`, the right arrow or the
 * space bar presses the main button (a presenter's clicker sends those).
 */
export function HostControls({ state, left, keys = false, dark = false }: { state: LiveState | null; left: number; keys?: boolean; dark?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch {
      setError("Alınmadı. İnterneti yoxlayıb yenidən basın.");
    } finally {
      setBusy(false);
    }
  }

  const open = () =>
    run(async () => {
      if (state && state.status !== "none" && state.status !== "finished" && !confirm("Gedən oyun dayanacaq və yeni oyun açılacaq. Davam edək?")) return;
      const r = await openQuizGameAction();
      if (r.error) setError(r.error);
    });
  const go = (to: "next" | "reveal" | "finish") =>
    run(async () => {
      if (!state?.gameId) return;
      if (to === "finish" && !confirm("Oyunu indi bitirək? Nəticələr göstəriləcək.")) return;
      await hostQuizAction(state.gameId, state.status, state.index, to);
    });

  const last = state ? state.index + 1 >= state.total : false;
  const primary: { label: string; onClick: () => void } | null = !state
    ? null
    : state.status === "none" || state.status === "finished"
      ? { label: "Yeni oyun aç", onClick: open }
      : state.status === "lobby"
        ? { label: "Başla: 1-ci sual", onClick: () => go("next") }
        : state.status === "question"
          ? { label: left > 0 ? "Cavabı indi göstər" : "Cavabı göstər", onClick: () => go("reveal") }
          : { label: last ? "Nəticələri göstər" : `Növbəti sual (${state.index + 2}/${state.total})`, onClick: () => go("next") };

  useEffect(() => {
    if (!keys || !primary) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(e.target.tagName)) return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        primary.onClick();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const ghost = dark ? "bg-white/10 text-white hover:bg-white/20" : "btn-ghost";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {primary && (
          <button onClick={primary.onClick} disabled={busy} className={dark ? "rounded-xl bg-orange px-4 py-2 text-sm font-bold text-white hover:bg-orange-2" : "btn-primary"}>
            {busy ? "…" : primary.label}
          </button>
        )}
        {state && (state.status === "lobby" || state.status === "question" || state.status === "reveal") && (
          <>
            <button onClick={() => go("finish")} disabled={busy} className={`rounded-xl px-3 py-2 text-sm font-semibold ${ghost}`}>
              Oyunu bitir
            </button>
            <button onClick={open} disabled={busy} className={`rounded-xl px-3 py-2 text-sm font-semibold ${ghost}`}>
              Yenidən başla
            </button>
          </>
        )}
      </div>
      {error && <p className={`text-sm ${dark ? "text-red-200" : "text-red-700"}`}>{error}</p>}
    </div>
  );
}

export function statusLine(state: LiveState | null, left: number): string {
  if (!state) return "Qoşulur…";
  switch (state.status) {
    case "none":
      return "Hələ oyun açılmayıb.";
    case "lobby":
      return `Lobbi açıqdır: ${state.players} iştirakçı qoşulub.`;
    case "question":
      return `Sual ${state.index + 1}/${state.total} · cavab verən: ${state.answered}/${state.players} · qalan: ${left} san`;
    case "reveal":
      return `Sual ${state.index + 1}/${state.total}: düzgün cavab göstərilir (${state.answered} cavab).`;
    case "finished":
      return `Oyun bitib (${state.players} iştirakçı).`;
  }
}
