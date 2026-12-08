export const LOCALES = ["az", "en", "ru"] as const;
export type Locale = (typeof LOCALES)[number];

export function asLocale(v: unknown): Locale {
  return v === "en" || v === "ru" ? v : "az";
}

/** A programme item's title in the viewer's language, falling back to Azerbaijani. */
/** The description in the reader's language, falling back to Azerbaijani when it is not filled in. */
export function itemDescription(item: { description: string; descriptionEn: string; descriptionRu: string }, locale: Locale): string {
  if (locale === "en" && item.descriptionEn) return item.descriptionEn;
  if (locale === "ru" && item.descriptionRu) return item.descriptionRu;
  return item.description;
}

export function itemTitle(item: { title: string; titleEn: string; titleRu: string }, locale: Locale): string {
  if (locale === "en" && item.titleEn) return item.titleEn;
  if (locale === "ru" && item.titleRu) return item.titleRu;
  return item.title;
}
