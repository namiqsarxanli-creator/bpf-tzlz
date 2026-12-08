import type { Locale } from "./locale";

/**
 * Networking vocabulary, from FACEMARK's target-audience document for
 * TZLZ'26 + Beynəlxalq Pərakəndə Forumu (received 27 Nov 2026).
 * Codes are stored in the database: rename labels freely, keep codes stable.
 */

type Text = Record<Locale, string>;
export type Option = Text & { code: string; hint?: Text };

/** The nine audience groups, in FACEMARK's priority order (1 = highest). */
export const ROLES: Option[] = [
  {
    code: "retail",
    az: "Pərakəndə şəbəkə",
    en: "Retail chain",
    ru: "Розничная сеть",
    hint: {
      az: "Supermarket, elektronika, geyim, aptek, tikinti mağazaları",
      en: "Supermarkets, electronics, fashion, pharmacy, DIY chains",
      ru: "Супермаркеты, электроника, одежда, аптеки, стройматериалы",
    },
  },
  {
    code: "logistics",
    az: "Təchizat zənciri və logistika",
    en: "Supply chain and logistics",
    ru: "Цепочка поставок и логистика",
    hint: {
      az: "3PL, anbar operatoru, yükdaşıma, ekspeditor, liman, azad zona",
      en: "3PL, warehousing, freight, forwarding, port, free zone",
      ru: "3PL, склады, грузоперевозки, экспедирование, порт, свободная зона",
    },
  },
  {
    code: "producer",
    az: "İstehsalçı / distribütor",
    en: "Producer / distributor",
    ru: "Производитель / дистрибьютор",
    hint: {
      az: "FMCG və yerli istehsalçı, idxalçı, brend nümayəndəsi",
      en: "FMCG and local producers, importers, brand representatives",
      ru: "FMCG и местные производители, импортёры, представители брендов",
    },
  },
  {
    code: "ecommerce",
    az: "E-ticarət və çatdırılma",
    en: "E-commerce and delivery",
    ru: "Электронная коммерция и доставка",
    hint: {
      az: "Marketpleys, onlayn mağaza, çatdırılma platforması, kuryer",
      en: "Marketplaces, online shops, delivery platforms, couriers",
      ru: "Маркетплейсы, онлайн-магазины, платформы доставки, курьеры",
    },
  },
  {
    code: "government",
    az: "Dövlət qurumu / tənzimləyici",
    en: "Government / regulator",
    ru: "Госорган / регулятор",
    hint: {
      az: "Nazirlik, vergi, gömrük, AQTA, KOBİA, AZPROMO",
      en: "Ministries, tax, customs, food safety, SME and export agencies",
      ru: "Министерства, налоги, таможня, AQTA, KOBİA, AZPROMO",
    },
  },
  {
    code: "tech",
    az: "Texnologiya və xidmət təchizatçısı",
    en: "Technology and service provider",
    ru: "Поставщик технологий и услуг",
    hint: {
      az: "ERP, WMS, POS, analitika, kibertəhlükəsizlik, qablaşdırma, soyuq zəncir",
      en: "ERP, WMS, POS, analytics, cybersecurity, packaging, cold chain",
      ru: "ERP, WMS, POS, аналитика, кибербезопасность, упаковка, холодовая цепь",
    },
  },
  {
    code: "finance",
    az: "Maliyyə sektoru",
    en: "Financial sector",
    ru: "Финансовый сектор",
    hint: {
      az: "Bank, lizinq, sığorta, fintech, ödəniş həlləri",
      en: "Banks, leasing, insurance, fintech, payments",
      ru: "Банки, лизинг, страхование, финтех, платёжные решения",
    },
  },
  {
    code: "association",
    az: "Peşəkar birlik / beynəlxalq təşkilat",
    en: "Association / international organisation",
    ru: "Ассоциация / международная организация",
    hint: {
      az: "TŞİİB üzvləri, AmCham, ASK, ticarət palataları, Dünya Bankı, ADB, EBRD",
      en: "Business associations, chambers of commerce, development banks",
      ru: "Деловые ассоциации, торговые палаты, Всемирный банк, АБР, ЕБРР",
    },
  },
  {
    code: "expert",
    az: "Ekspert, akademiya, media",
    en: "Expert, academia, media",
    ru: "Эксперт, академия, СМИ",
    hint: {
      az: "Konsaltinq və audit, universitet, biznes jurnalistikası",
      en: "Consulting and audit, universities, business media",
      ru: "Консалтинг и аудит, университеты, деловые СМИ",
    },
  },
  { code: "other", az: "Digər", en: "Other", ru: "Другое" },
];

/** Used both for "I'm looking for" and "I can offer"; a match is A.seeking ∩ B.offering. */
export const NEEDS: Option[] = [
  { code: "products", az: "Məhsul və tədarükçü", en: "Products and suppliers", ru: "Товары и поставщики" },
  { code: "sales_channel", az: "Satış kanalı / rəflərə çıxış", en: "Sales channel / shelf access", ru: "Канал сбыта / выход на полки" },
  { code: "distribution", az: "Distribusiya və nümayəndəlik", en: "Distribution and representation", ru: "Дистрибуция и представительство" },
  { code: "logistics", az: "Logistika, 3PL və anbar", en: "Logistics, 3PL and warehousing", ru: "Логистика, 3PL и склады" },
  { code: "cold_chain", az: "Soyuq zəncir", en: "Cold chain", ru: "Холодовая цепь" },
  { code: "last_mile", az: "Çatdırılma və last-mile", en: "Delivery and last mile", ru: "Доставка и последняя миля" },
  { code: "technology", az: "IT həllər (ERP, WMS, POS, analitika)", en: "IT solutions (ERP, WMS, POS, analytics)", ru: "ИТ-решения (ERP, WMS, POS, аналитика)" },
  { code: "cybersecurity", az: "Kibertəhlükəsizlik", en: "Cybersecurity", ru: "Кибербезопасность" },
  { code: "packaging", az: "Qablaşdırma və avtomatlaşdırma", en: "Packaging and automation", ru: "Упаковка и автоматизация" },
  { code: "financing", az: "Maliyyələşmə (kredit, lizinq)", en: "Financing (loans, leasing)", ru: "Финансирование (кредит, лизинг)" },
  { code: "payments", az: "Ödəniş, POS və ekvayrinq", en: "Payments, POS and acquiring", ru: "Платежи, POS и эквайринг" },
  { code: "insurance", az: "Sığorta (yük, anbar)", en: "Insurance (cargo, warehouse)", ru: "Страхование (грузы, склады)" },
  { code: "procurement", az: "Satınalma və tender imkanları", en: "Procurement and tenders", ru: "Закупки и тендеры" },
  { code: "export", az: "İxrac və xarici bazar", en: "Export and foreign markets", ru: "Экспорт и внешние рынки" },
  { code: "regulation", az: "Tənzimləmə və dövlət dəstəyi", en: "Regulation and public support", ru: "Регулирование и господдержка" },
  { code: "expertise", az: "Konsaltinq, audit, ekspertiza", en: "Consulting, audit, expertise", ru: "Консалтинг, аудит, экспертиза" },
  { code: "partnership", az: "Biznes tərəfdaşlığı / sponsorluq", en: "Business partnership / sponsorship", ru: "Деловое партнёрство / спонсорство" },
  { code: "talent", az: "Kadr və təcrübəçi", en: "Talent and interns", ru: "Кадры и стажёры" },
  { code: "media", az: "Media və tanıtım", en: "Media and promotion", ru: "СМИ и продвижение" },
];

export const INTERESTS: Option[] = [
  // Added on the event day (8 Dec 2026) at FACEMARK's request, first in the list.
  { code: "event", az: "Tədbir təşkilatçılığı", en: "Event management", ru: "Организация мероприятий" },
  { code: "category_management", az: "Kateqoriya idarəetməsi", en: "Category management", ru: "Категорийный менеджмент" },
  { code: "procurement", az: "Satınalmalar", en: "Procurement", ru: "Закупки" },
  { code: "store_operations", az: "Mağaza əməliyyatları", en: "Store operations", ru: "Операции магазинов" },
  { code: "inventory", az: "Anbar və inventar idarəetməsi", en: "Warehouse and inventory management", ru: "Управление складом и запасами" },
  { code: "logistics", az: "Logistika", en: "Logistics", ru: "Логистика" },
  { code: "cold_chain", az: "Soyuq zəncir", en: "Cold chain", ru: "Холодовая цепь" },
  { code: "ecommerce", az: "E-ticarət və last-mile", en: "E-commerce and last mile", ru: "E-commerce и последняя миля" },
  { code: "digital", az: "Rəqəmsal transformasiya", en: "Digital transformation", ru: "Цифровая трансформация" },
  { code: "traceability", az: "İzlənəbilirlik (GS1, barkod)", en: "Traceability (GS1, barcodes)", ru: "Прослеживаемость (GS1, штрихкоды)" },
  { code: "local_production", az: "Yerli istehsal", en: "Local production", ru: "Местное производство" },
  { code: "export", az: "İxrac", en: "Export", ru: "Экспорт" },
  { code: "tax_customs", az: "Vergi və gömrük", en: "Tax and customs", ru: "Налоги и таможня" },
  { code: "food_safety", az: "Qida təhlükəsizliyi", en: "Food safety", ru: "Безопасность пищевых продуктов" },
  { code: "competition", az: "Rəqabət və istehlak bazarı", en: "Competition and consumer market", ru: "Конкуренция и потребительский рынок" },
  { code: "consumer_rights", az: "İstehlakçı hüquqları", en: "Consumer rights", ru: "Права потребителей" },
  { code: "labour", az: "Əmək münasibətləri", en: "Labour relations", ru: "Трудовые отношения" },
  { code: "payments", az: "Ödənişlər və fintech", en: "Payments and fintech", ru: "Платежи и финтех" },
  { code: "investment", az: "İnvestisiya və maliyyələşmə", en: "Investment and financing", ru: "Инвестиции и финансирование" },
  { code: "sustainability", az: "Dayanıqlı inkişaf", en: "Sustainability", ru: "Устойчивое развитие" },
  { code: "standards", az: "Standartlar və keyfiyyət", en: "Standards and quality", ru: "Стандарты и качество" },
];

/**
 * How naturally two groups do business together, 0-30, symmetric. Weighted by
 * FACEMARK's priorities: retail leaders first, then supply chain, then producers.
 */
const ROLE_AFFINITY: Record<string, Record<string, number>> = {
  retail: { producer: 30, logistics: 25, tech: 25, ecommerce: 20, finance: 20, government: 15, association: 10, expert: 10 },
  logistics: { producer: 25, ecommerce: 25, tech: 20, finance: 15, government: 15, association: 10, expert: 5 },
  producer: { ecommerce: 25, finance: 20, government: 15, tech: 15, association: 10, expert: 5 },
  ecommerce: { tech: 15, finance: 15, government: 5, expert: 5 },
  government: { association: 10, finance: 5, expert: 5 },
  tech: { finance: 10, expert: 5 },
  finance: { association: 5 },
  association: { expert: 5 },
};

export function roleAffinity(a: string, b: string): number {
  return ROLE_AFFINITY[a]?.[b] ?? ROLE_AFFINITY[b]?.[a] ?? 0;
}

export function label(list: Option[], code: string, locale: Locale): string {
  return list.find((o) => o.code === code)?.[locale] ?? code;
}

export const ROLE_CODES = ROLES.map((r) => r.code);
export const NEED_CODES = NEEDS.map((n) => n.code);
export const INTEREST_CODES = INTERESTS.map((i) => i.code);
