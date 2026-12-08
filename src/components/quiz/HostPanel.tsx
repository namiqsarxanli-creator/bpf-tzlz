"use client";

import { HostControls, statusLine } from "./HostControls";
import { useQuizLive, useSecondsLeft } from "./useQuizLive";

/** The live game box at the top of /facemark/quiz. */
export function HostPanel() {
  const { state, offset } = useQuizLive();
  const left = useSecondsLeft(state, offset);
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-ink" aria-live="polite">
        {statusLine(state, left)}
      </p>
      <HostControls state={state} left={left} />
    </div>
  );
}
