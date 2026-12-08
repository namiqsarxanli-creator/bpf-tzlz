"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** The organiser panel's own tabs (FACEMARK sees only these sections). */
export function FacemarkTabs({ unread }: { unread: number }) {
  const path = usePathname();
  const tabs = [
    { href: "/facemark", label: "Ümumi" },
    { href: "/facemark/program", label: "Proqram" },
    { href: "/facemark/sponsors", label: "Sponsorlar" },
    { href: "/facemark/quiz", label: "Viktorina" },
    { href: "/facemark/feedback", label: "Təklif və iradlar", badge: unread },
  ];
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-2" aria-label="FACEMARK">
      {tabs.map((t) => {
        const active = t.href === "/facemark" ? path === "/facemark" : path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold transition-colors ${
              active ? "bg-white text-navy" : "text-white/85 hover:bg-white/10"
            }`}
          >
            {t.label}
            {!!t.badge && <span className="rounded-full bg-orange px-1.5 text-[11px] leading-5 text-white">{t.badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
