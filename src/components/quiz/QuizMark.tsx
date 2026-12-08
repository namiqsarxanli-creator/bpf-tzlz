/**
 * The quiz's own mark: the four answer shapes on the event's navy, the "right answer" in orange.
 * Used where the quiz is offered (the home card) instead of a plain question mark.
 */
export function QuizMark({ className = "size-11" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={`shrink-0 ${className}`} aria-hidden>
      <rect width="48" height="48" rx="14" fill="var(--navy)" />
      <rect x="5" y="5" width="38" height="38" rx="10" fill="var(--navy-2)" />
      {/* triangle · diamond / circle · square, as on the answer buttons */}
      <path d="M15.5 9.5 21.5 20h-12z" fill="#fff" />
      <path d="M32.5 9 38 14.5 32.5 20 27 14.5z" fill="#FF8A3D" />
      <circle cx="15.5" cy="32.5" r="5.5" fill="#fff" />
      <rect x="27.5" y="27.5" width="10" height="10" rx="1.5" fill="#fff" />
    </svg>
  );
}
