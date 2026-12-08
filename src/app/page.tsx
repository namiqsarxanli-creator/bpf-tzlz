import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandCredit } from "@/components/BrandCredit";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { getCurrentUser } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import posterAz from "../../public/poster-az.jpg";
import posterEn from "../../public/poster-en.jpg";

/** Landing: the official event poster (FACEMARK, Instagram 27 Oct 2026), unchanged, with the app's actions under it. */
export default async function Landing() {
  const user = await getCurrentUser();
  if (user) redirect("/home");
  const { t, locale } = await getDict();
  // There is no Russian poster: Russian readers get the English one.
  const en = locale !== "az";

  return (
    <div className="-mx-4 -my-5 min-h-dvh bg-[#1E2A66] text-white">
      <div>
      <div className="relative">
        <Image
          src={en ? posterEn : posterAz}
          alt={`${t.eventName}, ${t.eventWhen}`}
          priority
          placeholder="blur"
          sizes="480px"
          className="block h-auto w-full"
        />
      </div>
      <div className="flex flex-col gap-2.5 px-5 pb-6 pt-5">
        <LanguageSwitch current={locale} className="mb-1 self-center" />
        <Link href="/login" className="flex min-h-[52px] items-center justify-center rounded-2xl bg-[#C2410C] text-base font-extrabold text-white hover:bg-[#9A3412]">
          {t.signIn}
        </Link>
        <Link
          href="/program"
          className="flex min-h-[52px] items-center justify-center rounded-2xl border border-white/35 bg-white/10 text-base font-extrabold text-white hover:bg-white/20"
        >
          {t.landing.seeProgram}
        </Link>
        <Link href="/sponsors" className="mt-1 self-center py-2 text-sm font-semibold text-white/85 underline-offset-4 hover:underline">
          {t.sponsors.title}
        </Link>
      </div>
      </div>
      <div className="pb-6">
        <BrandCredit onDark />
      </div>
    </div>
  );
}
