import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import type { Locale } from "@/lib/locale";
import chainSkyline from "../../public/art/chain-skyline.jpg";
import claw from "../../public/art/claw.jpg";
import logosAz from "../../public/art/logos-az.jpg";
import logosEn from "../../public/art/logos-en.jpg";

/*
 * Pieces of the official event visuals (Instagram, @supplychainleaderssummit),
 * cropped, never redrawn: the chain over the Baku skyline, the robot claw that picks
 * a load, and the BPF & TZLZ logo band. English art stands in for Russian, as there is none.
 */

export function LogoBand({ locale, className = "" }: { locale: Locale; className?: string }) {
  return (
    <Image
      src={locale === "az" ? logosAz : logosEn}
      alt="Beynəlxalq Pərakəndə Forumu 2026 & Təchizat Zənciri Liderləri Zirvəsi"
      sizes="480px"
      className={`block h-auto w-full ${className}`}
    />
  );
}

// The claw's photo ground fades into whatever blue it hangs over.
const clawFade: CSSProperties = {
  maskImage: "linear-gradient(to right, transparent 0%, #000 30%)",
  WebkitMaskImage: "linear-gradient(to right, transparent 0%, #000 30%)",
};

/** The robot claw, hanging from the top edge of a blue section, sized to the section's full height. */
export function Claw({ className = "" }: { className?: string }) {
  return (
    <Image
      src={claw}
      alt=""
      aria-hidden
      sizes="200px"
      style={clawFade}
      className={`pointer-events-none absolute top-0 h-full w-auto select-none ${className}`}
    />
  );
}

/**
 * A page title on the poster's striped blue. "chain": the chain and skyline rise behind it;
 * "claw": the robot claw reaches down beside it (pages about finding and picking).
 */
export function PageBanner({
  title,
  subtitle,
  art = "chain",
  children,
}: {
  title: string;
  subtitle?: string;
  art?: "chain" | "claw";
  children?: ReactNode;
}) {
  return (
    <section
      className={`poster-bg relative -mx-4 -mt-5 mb-4 flex flex-col justify-start overflow-hidden rounded-b-[28px] px-4 pb-8 pt-6 text-white shadow-[0_10px_24px_rgba(15,37,87,0.18)] ${
        art === "claw" ? "min-h-[250px]" : "min-h-[190px]"
      }`}
    >
      {art === "chain" ? (
        <>
          <Image src={chainSkyline} alt="" aria-hidden sizes="480px" className="pointer-events-none absolute inset-x-0 bottom-0 h-full w-full object-cover object-bottom opacity-80" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#1C3796]/90 via-[#1C3796]/55 to-transparent" aria-hidden />
        </>
      ) : (
        <Claw className="right-1" />
      )}
      <div className="relative">
        <h1 className="text-2xl font-extrabold tracking-tight drop-shadow">{title}</h1>
        {subtitle && <p className={`mt-1 text-sm text-white/85 drop-shadow ${art === "claw" ? "max-w-[58%]" : "max-w-[75%]"}`}>{subtitle}</p>}
        {children}
      </div>
    </section>
  );
}

export function ChainSkyline({ className = "" }: { className?: string }) {
  return <Image src={chainSkyline} alt="" aria-hidden sizes="480px" className={`block h-full w-full object-cover ${className}`} />;
}
