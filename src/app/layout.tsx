import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import { logoutAction } from "@/app/actions";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { BrandCredit } from "@/components/BrandCredit";
import { BottomNav } from "@/components/BottomNav";
import { HideOnLanding } from "@/components/HideOnLanding";
import { getCurrentUser } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "BPF & TZLZ 2026",
  description: "Beynəlxalq Pərakəndə Forumu & Təchizat Zənciri Liderləri Zirvəsi, 8 dekabr 2026, Bakı Konqres Mərkəzi",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0f2557", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { t, locale } = await getDict();
  const user = await getCurrentUser();
  const signedIn = !!user?.passwordHash && user.profileComplete;

  return (
    <html lang={locale} className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#DDE1EC]">
        <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-bg shadow-[0_0_40px_rgba(15,37,87,0.12)]">
        <HideOnLanding>
        <header className="brand-gradient text-white">
          <div className="flex items-center gap-2 px-4 py-3">
            <Link href={user ? "/home" : "/"} className="min-w-0 flex-1 leading-tight">
              <span className="block whitespace-nowrap text-sm font-bold tracking-wide">{t.eventShort}</span>
              <span className="block truncate text-[11px] opacity-80">{t.eventWhen}</span>
            </Link>
            <LanguageSwitch current={locale} compact />
            {user ? (
              <form action={logoutAction}>
                <button className="rounded-lg bg-white/15 px-2 py-1.5 text-[11px] font-semibold">{t.signOut}</button>
              </form>
            ) : (
              <Link href="/login" className="rounded-lg bg-orange px-3 py-1.5 text-xs font-semibold">
                {t.signIn}
              </Link>
            )}
          </div>
        </header>
        </HideOnLanding>

        <main className="w-full flex-1 px-4 py-5">{children}</main>

        <HideOnLanding>
        <footer className={`w-full px-4 pt-4 text-center text-xs text-muted ${signedIn ? "pb-24" : "pb-8"}`}>
          <p className="mb-4 flex justify-center gap-4 text-[13px] font-medium">
            <Link href="/sponsors" className="text-navy hover:text-orange">
              {t.sponsors.title}
            </Link>
            {user && (
              <Link href="/feedback" className="text-navy hover:text-orange">
                {t.feedback.title}
              </Link>
            )}
          </p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em]">{t.organisers}</p>
          <p className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-0.5 text-ink/70">
            <span className="whitespace-nowrap">“Ticarət Şəbəkələrinin İnkişafı” İB</span>
            <span className="whitespace-nowrap">FACEMARK</span>
            <span className="whitespace-nowrap">ADMEDIA</span>
          </p>
          <div className="mt-3">
            <BrandCredit />
          </div>
        </footer>
        </HideOnLanding>

        {signedIn && (
          <BottomNav
            items={[
              { href: "/home", label: t.nav.home, icon: "home" },
              { href: "/program", label: t.nav.program, icon: "calendar" },
              { href: "/people", label: t.nav.people, icon: "users" },
              { href: "/meetings", label: t.nav.meetings, icon: "chat" },
              { href: "/card", label: t.nav.card, icon: "qr" },
            ]}
          />
        )}
        </div>
      </body>
    </html>
  );
}
