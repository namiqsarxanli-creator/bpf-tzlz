/** The white answer shape (triangle, diamond, circle, square), so colour-blind players can tell answers apart. */
export function Shape({ kind, className = "size-6" }: { kind: "triangle" | "diamond" | "circle" | "square"; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      {kind === "triangle" && <path d="M12 3 22 20H2z" />}
      {kind === "diamond" && <path d="M12 2 22 12 12 22 2 12z" />}
      {kind === "circle" && <circle cx="12" cy="12" r="10" />}
      {kind === "square" && <rect x="3" y="3" width="18" height="18" rx="1.5" />}
    </svg>
  );
}
