import { logoUrl, type PublicSponsor } from "@/lib/content";

/** The logo on a white plate (logos are made for white), or the name when there is no logo yet. */
export function SponsorLogo({ s, className = "h-20" }: { s: PublicSponsor; className?: string }) {
  return (
    <div className={`flex items-center justify-center overflow-hidden rounded-xl bg-white p-3 ${className}`}>
      {s.hasLogo ? (
        // A plain <img>: the bytes come from our own route with long caching, no resizing needed.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl(s)} alt={s.name} loading="lazy" className="max-h-full max-w-full object-contain" />
      ) : (
        <span className="text-center text-sm font-bold leading-tight text-navy">{s.name}</span>
      )}
    </div>
  );
}
