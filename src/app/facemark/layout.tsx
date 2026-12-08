import type { Metadata } from "next";
import { BrandCredit } from "@/components/BrandCredit";
import { FacemarkTabs } from "@/components/FacemarkTabs";
import { feedbackCounts } from "@/lib/content";
import { getCurrentStaff } from "@/lib/staff";
import { staffLogoutAction } from "./actions";

// FACEMARK's organiser panel: its own entrance (/facemark/login), its own accounts, its own
// frame. It is never linked from attendee pages and is kept out of search results.
export const metadata: Metadata = { title: "FACEMARK · Təşkilatçı paneli", robots: { index: false, follow: false } };

export default async function FacemarkLayout({ children }: LayoutProps<"/facemark">) {
  const staff = await getCurrentStaff();
  const unread = staff ? (await feedbackCounts()).unread : 0;
  return (
    <div className="-mx-4 -mt-5 flex min-h-[calc(100dvh-2.5rem)] flex-col">
      <header className="brand-gradient sticky top-0 z-20 text-white shadow-[0_6px_16px_rgba(15,37,87,0.18)]">
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-sm font-extrabold tracking-wide">FACEMARK</p>
            <p className="truncate text-[11px] opacity-80">Təşkilatçı paneli · BPF &amp; TZLZ 2026</p>
          </div>
          {staff && (
            <>
              <span className="hidden max-w-[40%] truncate text-xs opacity-85 min-[380px]:block">{staff.name || staff.login}</span>
              <form action={staffLogoutAction}>
                <button className="rounded-lg bg-white/15 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-white/25">Çıxış</button>
              </form>
            </>
          )}
        </div>
        {staff && <FacemarkTabs unread={unread} />}
      </header>
      <div className="flex-1 px-4 pt-5">{children}</div>
      <footer className="px-4 pb-6 pt-8">
        <BrandCredit />
      </footer>
    </div>
  );
}
