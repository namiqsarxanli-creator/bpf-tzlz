"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * The attendee header and footer are hidden on the landing page (the event poster itself
 * carries the logos and organisers) and in FACEMARK's panel, which has its own frame.
 */
export function HideOnLanding({ children }: { children: ReactNode }) {
  const path = usePathname();
  return path === "/" || path === "/facemark" || path.startsWith("/facemark/") ? null : <>{children}</>;
}
