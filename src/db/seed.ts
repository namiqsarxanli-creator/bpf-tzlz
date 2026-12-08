import { and, eq, sql } from "drizzle-orm";
import type { AppDb } from "./index";
import { programItems, type Speaker } from "./schema";

type SeedItem = {
  kind: "session" | "other";
  code?: string;
  title: string;
  titleEn?: string;
  titleRu?: string;
  description?: string;
  hall?: "auditorium" | "b3b4" | "";
  startsAt: string;
  endsAt: string;
  speakers?: Speaker[];
};

const mod = (name: string, title: string, titleEn = ""): Speaker => ({ name, title, ...(titleEn ? { titleEn } : {}), role: "moderator" });
const sp = (name: string, title: string, titleEn = ""): Speaker => ({ name, title, ...(titleEn ? { titleEn } : {}), role: "speaker" });

const ARAZ = ["Araz İmanov", "“Ticarət Şəbəkələrinin İnkişafı” ictimai birliyi - İdarə Heyətinin sədri", "Retail Networks Development Union – Chair of the Board"] as const;

/**
 * The final programme ("BPF & TZLZ Proqram" PDF, 5 Dec 2026); descriptions from the
 * presentation. FACEMARK can still edit it in /facemark/program, so the database, not
 * this list, is what attendees see.
 */
export const SEED_PROGRAM: SeedItem[] = [
  { kind: "other", title: "Qeydiyyat və qəhvə fasiləsi", titleEn: "Registration and coffee break", titleRu: "Регистрация и кофе-брейк", startsAt: "09:00", endsAt: "09:45" },
  { kind: "other", title: "Bədii hissə", titleEn: "Entertainment programme", titleRu: "Художественная часть", hall: "auditorium", startsAt: "09:45", endsAt: "10:00" },
  {
    kind: "session",
    code: "opening",
    title: "Açılış nitqləri",
    titleEn: "Opening speeches", titleRu: "Вступительные речи",
    description: "Təşkilatçının salamlama nitqi.",
    hall: "auditorium",
    startsAt: "10:00",
    endsAt: "11:00",
    speakers: [
      sp(...ARAZ),
      sp("Cəfər Babayev", "Antiinhisar və İstehlak Bazarına Nəzarət Dövlət Agentliyi - Sədrin birinci müavini", "State Agency for Antimonopoly and Consumer Market Control – First Deputy Chairman"),
      sp("Alp Önder Özpamukçu", "Gıda Perakendecileri Derneği - İdarə Heyətinin sədri", "Gıda Perakendecileri Derneği (Food Retailers Association, Türkiye) – Chair of the Board"),
    ],
  },
  {
    kind: "session",
    code: "I",
    title: "Dövlət-biznes dialoqu",
    titleEn: "Government-business dialogue", titleRu: "Диалог государства и бизнеса",
    description:
      "Vergi, gömrük, əmək münasibətləri, qida təhlükəsizliyi, rəqabət və ödənişlərlə bağlı praktiki məsələlərin konkret nümunələr əsasında müzakirəsi.",
    hall: "auditorium",
    startsAt: "11:00",
    endsAt: "12:30",
    speakers: [
      mod("Nazim Müzəffərli (İmanov)", "Elm və Təhsil Nazirliyinin İqtisadiyyat İnstitutunun Baş direktoru, Professor", "Institute of Economics, Ministry of Science and Education – Director General, Professor"),
      sp("Samirə Musayeva", "Dövlət Vergi Xidməti - Xidmət rəisinin müavini", "State Tax Service – Deputy Head of Service"),
      sp("Kənan Əsədov", "Dövlət Gömrük Komitəsi - Aparat rəhbəri", "State Customs Committee – Head of the Apparatus"),
      sp("Yusif Tapdıqlı", "Antiinhisar və İstehlak Bazarına Nəzarət Dövlət Agentliyi - İstehlak bazarına nəzarət şöbəsinin müdiri", "State Agency for Antimonopoly and Consumer Market Control – Head of the Consumer Market Control Department"),
      sp("Fərid Əfəndiyev", "Dövlət Reklam Agentliyi - Aparatın Hüquq şöbəsinin müdiri", "State Advertising Agency – Head of the Legal Department"),
      sp("Elgün Məhəmmədəlizadə", "“Aqrar Tədarük və Təchizat” ASC - İdarə Heyətinin sədri", "Agrarian Procurement and Supply OJSC – Chair of the Board"),
    ],
  },
  { kind: "other", title: "Nahar fasiləsi", titleEn: "Lunch break", titleRu: "Обеденный перерыв", startsAt: "12:30", endsAt: "14:00" },
  {
    kind: "session",
    code: "II",
    title: "Beynəlxalq təcrübə",
    titleEn: "International experience", titleRu: "Международный опыт",
    description:
      "Beynəlxalq pərakəndə təşkilatlarının iştirakı ilə tənzimləmə, standartlar, təchizatçı münasibətləri, istehlakçı hüquqları və dayanıqlı inkişaf üzrə təcrübə mübadiləsi.",
    hall: "auditorium",
    startsAt: "14:00",
    endsAt: "15:30",
    speakers: [
      mod("Ayxan İsmayılov", "Biznes mükəmməlliyi layihələri üzrə ekspert", "Expert in business excellence projects"),
      sp("Tülin Tarlan", "Turgut Aydın Holding - İdarə Heyətinin üzvü", "Turgut Aydin Holding – Member of the Board"),
      sp("Chatrchai Tuongratanaphan", "Asiya-Sakit Okean Pərakəndəçilər Assosiasiyaları Federasiyası - Daimi katibliyin rəhbəri", "Federation of Asia-Pacific Retailers Associations – Head of the Permanent Secretariat"),
      sp("Toshiyuki Abe", "Kaigai Advisory Co., Ltd. (Tailand), Asean Japan Consulting Co., Ltd. (Yaponiya) - Baş icraçı direktor", "Kaigai Advisory Co., Ltd. (Thailand), Asean Japan Consulting Co., Ltd. (Japan) – Chief Executive Officer"),
      sp("Jaime Teixeira", "“Azərbaycan Supermarket” MMC - Baş icraçı direktor", "Azerbaijan Supermarket LLC – Chief Executive Officer"),
    ],
  },
  {
    kind: "session",
    code: "III",
    title: "Dövlət və özəl satınalmalarda yeni çağırışlar",
    titleEn: "New challenges in public and private procurement", titleRu: "Новые вызовы в государственных и частных закупках",
    description: "Məlumat qərara çevriləndə dəyər başlayır.",
    hall: "b3b4",
    startsAt: "14:10",
    endsAt: "16:10",
    speakers: [
      // The PDF names a keynote ("Məruzəçi") before the moderator; there is no such role, so it is in his title.
      sp("Məcid Mirzəyev", "Məruzəçi - Layihə rəhbəri, 4SİM (Dördüncü Sənaye İnqilabının Təhlili və Koordinasiyası Mərkəzi)", "Keynote – Project Manager, 4SIM (Centre for Analysis and Coordination of the Fourth Industrial Revolution)"),
      mod("Elşən Həsənov", "Satınalma və Müqavilə İdarəetməsi üzrə Konsultant", "Procurement and Contract Management Consultant"),
      sp("Məhəmməd Zülfüqarlı", "Ultra Technologies - Baş satış direktoru / partnyor", "Ultra Technologies – Chief Sales Director / Partner"),
      sp("Əhməd Həsənov", "Satınalmalar üzrə ekspert", "Procurement Expert"),
      sp("Ramal Bəşirov", "“B2B Group” MMC - Direktor", "B2B Group LLC – Director"),
      sp("Vüsal Qarayev", "Dövlət Vergi Xidməti - Vergi risklərinin idarə edilməsi Baş idarəsinin rəis müavini", "State Tax Service – Deputy Head of the Tax Risk Management Department"),
    ],
  },
  { kind: "other", title: "Qəhvə fasiləsi", titleEn: "Coffee break", titleRu: "Кофе-брейк", startsAt: "15:30", endsAt: "16:20" },
  {
    kind: "session",
    code: "IV",
    title: "Pərakəndə ticarətin strateji əhəmiyyəti və mövcud çağırışları",
    titleEn: "Strategic importance of retail and current challenges", titleRu: "Стратегическое значение розничной торговли и текущие вызовы",
    description:
      "Sektorun iqtisadi rolu, xərc strukturu, yerli dəyər zəncirləri və investisiya ehtiyaclarının biznes təcrübəsi əsasında müzakirəsi.",
    hall: "auditorium",
    startsAt: "16:10",
    endsAt: "17:30",
    speakers: [
      mod(...ARAZ),
      sp("Natəvan İbrahimova", "“OBA Market” MMC - İdarə Heyətinin sədri", "OBA Market LLC – Chair of the Board"),
      sp("Ramil Məmmədli", "“GRAND-MART” MMC - Baş icraçı direktor", "GRAND-MART LLC – Chief Executive Officer"),
      sp("Burhan Sevahil", "“AL Market” MMC - Baş direktor", "AL Market LLC – General Director"),
    ],
  },
  {
    kind: "session",
    code: "V",
    title: "Təchizat zəncirində rəqəmsal transformasiya və innovasiyalar",
    titleEn: "Digital transformation and innovations in the supply chain", titleRu: "Цифровая трансформация и инновации в цепочке поставок",
    description: "Əlaqə məsafəni deyil, imkanı qısaldır.",
    hall: "b3b4",
    startsAt: "16:20",
    endsAt: "17:50",
    speakers: [
      mod("Ziya Hacılı", "Sahibkarlar (İşəgötürənlər) Təşkilatları Milli Konfederasiyası, Karabakh Group - Baş katib, Baş icraçı direktor", "National Confederation of Entrepreneurs (Employers) Organisations, Karabakh Group – Secretary General, CEO"),
      sp("Qabil Qasımov", "Megasec - Direktor", "Megasec – Director"),
      sp("Bülent Demirhan", "Scalar Vision - Təsisçi və Baş direktor", "Scalar Vision – Founder and Chief Executive Officer"),
      sp("Ramil Əfəndizadə", "SOCAR Downstream - Materialların idarə edilməsi üzrə menecer", "SOCAR Downstream – Material Management Manager"),
      sp("Salih Tüfekçi", "Türkiyə–Azərbaycan İş Adamları İB - İdarə Heyətinin üzvü", "Türkiye–Azerbaijan Businessmen Public Union – Member of the Board"),
      sp("Rauf Əzizli", "Antiinhisar və İstehlak Bazarına Nəzarət Dövlət Agentliyi - Dövlət satınalmalarının araşdırılması və rəqəmsal idarəetmə şöbəsinin müdiri v.m.i.e.", "State Agency for Antimonopoly and Consumer Market Control – Acting Head, Department of Investigation of Public Procurement and Digital Management"),
    ],
  },
];

/**
 * Fills an empty programme with SEED_PROGRAM, once. It never touches a programme that has
 * any row (FACEMARK's edits stay). Two app processes starting at the same moment take a
 * lock in turn, so the second one sees the rows of the first and inserts nothing.
 */
export async function seedProgramIfEmpty(db: AppDb): Promise<void> {
  if (process.env.SEED_PROGRAM === "0") return;
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('bpf:seed-program'))`);
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(programItems);
    if (n > 0) return;
    await tx.insert(programItems).values(
      SEED_PROGRAM.map((i) => ({
      kind: i.kind,
      code: i.code ?? "",
      title: i.title,
      titleEn: i.titleEn ?? "",
      titleRu: i.titleRu ?? "",
      description: i.description ?? "",
      descriptionEn: DESCRIPTION_TRANSLATIONS[i.description ?? ""]?.en ?? "",
      descriptionRu: DESCRIPTION_TRANSLATIONS[i.description ?? ""]?.ru ?? "",
      hall: i.hall ?? "",
      startsAt: i.startsAt,
      endsAt: i.endsAt,
      speakers: i.speakers ?? [],
      })),
    );
  });
}

/** English and Russian for the starting descriptions (audit F12); FACEMARK can change them in the panel. */
const DESCRIPTION_TRANSLATIONS: Record<string, { en: string; ru: string }> = {
  "Təşkilatçının salamlama nitqi.": {
    en: "Welcome address by the organisers.",
    ru: "Приветственное слово организаторов.",
  },
  "Vergi, gömrük, əmək münasibətləri, qida təhlükəsizliyi, rəqabət və ödənişlərlə bağlı praktiki məsələlərin konkret nümunələr əsasında müzakirəsi.": {
    en: "Practical issues of tax, customs, labour relations, food safety, competition and payments, discussed through real cases.",
    ru: "Практические вопросы налогов, таможни, трудовых отношений, безопасности пищевых продуктов, конкуренции и платежей на конкретных примерах.",
  },
  "Beynəlxalq pərakəndə təşkilatlarının iştirakı ilə tənzimləmə, standartlar, təchizatçı münasibətləri, istehlakçı hüquqları və dayanıqlı inkişaf üzrə təcrübə mübadiləsi.": {
    en: "International retail organisations share experience in regulation, standards, supplier relations, consumer rights and sustainability.",
    ru: "Обмен опытом с международными организациями розничной торговли: регулирование, стандарты, отношения с поставщиками, права потребителей и устойчивое развитие.",
  },
  "Məlumat qərara çevriləndə dəyər başlayır.": {
    en: "Value begins when data turns into decisions.",
    ru: "Ценность начинается там, где данные становятся решениями.",
  },
  "Sektorun iqtisadi rolu, xərc strukturu, yerli dəyər zəncirləri və investisiya ehtiyaclarının biznes təcrübəsi əsasında müzakirəsi.": {
    en: "The sector's economic role, cost structure, local value chains and investment needs, discussed from business experience.",
    ru: "Экономическая роль отрасли, структура затрат, местные цепочки создания стоимости и потребности в инвестициях на основе опыта бизнеса.",
  },
  "Əlaqə məsafəni deyil, imkanı qısaldır.": {
    en: "Connection shortens not the distance, but the way to opportunity.",
    ru: "Связь сокращает не расстояние, а путь к возможностям.",
  },
};

/**
 * Fills the English and Russian descriptions of items that still have the starting Azerbaijani
 * text and no translation yet. Never overwrites what FACEMARK wrote; safe to run on every start.
 */
export async function fillDescriptionTranslations(db: AppDb): Promise<void> {
  for (const [az, { en, ru }] of Object.entries(DESCRIPTION_TRANSLATIONS)) {
    await db
      .update(programItems)
      .set({ descriptionEn: en })
      .where(and(eq(programItems.description, az), eq(programItems.descriptionEn, "")));
    await db
      .update(programItems)
      .set({ descriptionRu: ru })
      .where(and(eq(programItems.description, az), eq(programItems.descriptionRu, "")));
  }
}
