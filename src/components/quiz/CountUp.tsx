"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A number that counts up to its new value (Kahoot-style) instead of jumping.
 * It starts from the value it showed before, so a leaderboard row keeps counting from the
 * last question's score; `from` sets the very first start (0 for a podium).
 */
export function CountUp({ value, from, ms = 1200, className }: { value: number; from?: number; ms?: number; className?: string }) {
  const [shown, setShown] = useState(from ?? value);
  const start = useRef(from ?? value);

  useEffect(() => {
    const a = start.current;
    if (a === value) return;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = reduce ? 1 : Math.min(1, (now - t0) / ms);
      const eased = 1 - Math.pow(1 - p, 3); // fast first, gentle at the end
      const v = Math.round(a + (value - a) * eased);
      start.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);

  return <span className={`tabular-nums ${className ?? ""}`}>{shown}</span>;
}
