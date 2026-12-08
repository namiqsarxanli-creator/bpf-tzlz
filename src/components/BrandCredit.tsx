import Image from "next/image";
import logoInk from "../../public/aiworks-logo-ink.png";
import logoWhite from "../../public/aiworks-logo-reversed.png";

/**
 * "Powered by aiworks", small, from the official logo pack (Downloads/AI Works Logo Design.zip):
 * the "reversed" lockup (white, light-blue dot) on the dark event blue, the standard one on light pages.
 * The logo's letters sit on the bottom edge of the image, so text and logo share a baseline
 * (items-baseline) instead of being centred: centring left "Powered by" floating above "works".
 */
export function BrandCredit({ onDark = false }: { onDark?: boolean }) {
  return (
    <a
      href="https://aiworks.az/"
      target="_blank"
      rel="noopener noreferrer"
      className={`mx-auto flex min-h-11 w-fit items-center justify-center text-[11px] leading-none ${onDark ? "text-white/70" : "text-muted"}`}
    >
      <span className="flex items-baseline gap-[5px]">
        <span>Powered by</span>
        <Image src={onDark ? logoWhite : logoInk} alt="aiworks" width={50} height={15} className={onDark ? "opacity-90" : "opacity-85"} />
      </span>
    </a>
  );
}
