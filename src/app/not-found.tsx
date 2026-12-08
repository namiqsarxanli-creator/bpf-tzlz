import type { Metadata } from "next";
import Link from "next/link";
import { ChainSkyline } from "@/components/EventArt";
import { getCurrentUser } from "@/lib/auth";
import { getDict } from "@/lib/i18n";

export const metadata: Metadata = { title: "404 · BPF & TZLZ 2026" };

/** Any unknown address: in the event's look, in the visitor's language, with a way back. */
export default async function NotFound() {
  const [{ t }, user] = await Promise.all([getDict(), getCurrentUser()]);
  return (
    <div className="space-y-5">
      <section className="poster-bg relative -mx-4 -mt-5 overflow-hidden rounded-b-[28px] text-white shadow-[0_10px_24px_rgba(15,37,87,0.18)]">
        <div className="relative h-[230px]">
          <ChainSkyline className="absolute inset-0" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#1C3796] via-[#1C3796]/50 to-[#1E2A66]/90" aria-hidden />
          <div className="absolute inset-x-0 top-6 px-5">
            <p className="text-6xl font-extrabold tracking-tight drop-shadow">404</p>
            <h1 className="mt-2 text-xl font-extrabold drop-shadow">{t.notFound.title}</h1>
          </div>
        </div>
      </section>
      <p className="text-center text-sm text-muted">{t.notFound.lead}</p>
      <div className="flex flex-col gap-2.5">
        <Link href={user ? "/home" : "/"} className="btn-primary w-full">
          {t.notFound.home}
        </Link>
        <Link href="/program" className="btn-ghost w-full">
          {t.landing.seeProgram}
        </Link>
      </div>
    </div>
  );
}
