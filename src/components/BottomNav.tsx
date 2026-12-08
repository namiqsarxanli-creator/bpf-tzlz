"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/Icon";

/** The phone-style tab bar; the current section is highlighted. */
export function BottomNav({ items }: { items: { href: string; label: string; icon: IconName }[] }) {
  const path = usePathname();
  if (path === "/facemark" || path.startsWith("/facemark/")) return null; // the panel has its own tabs
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[480px] border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur" aria-label="Main">
      <div className="grid grid-cols-5 text-center text-[11px] font-medium">
        {items.map(({ href, label, icon }) => {
          const active = path === href || path.startsWith(`${href}/`) || (href === "/program" && path === "/my-program");
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-1 pb-2 pt-2.5 transition-colors ${active ? "text-navy" : "text-muted hover:text-navy"}`}
            >
              <Icon name={icon} className={`size-[22px] ${active ? "text-orange" : ""}`} />
              <span className={active ? "font-semibold" : ""}>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
