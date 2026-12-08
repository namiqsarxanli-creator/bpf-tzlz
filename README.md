# BPF & TZLZ 2026 — tədbir tətbiqi

Beynəlxalq Pərakəndə Forumu & III Təchizat Zənciri Liderləri Zirvəsi · 8 dekabr 2026 · Bakı Konqres Mərkəzi.
Təşkilatçı: FACEMARK (TŞİİB, ADMEDIA ilə). Rəqəmsal tərəfdaş: AIWorks.

Telefonda brauzerdə açılan tətbiq, quraşdırma tələb etmir. Dillər: az / en.

## Funksiyalar

| | |
|---|---|
| **Giriş** | İlk dəfə: e-poçta 6 rəqəmli kod → **şifrə təyin edir** → profil. Sonrakı girişlər: e-poçt + şifrə, kod lazım deyil. Şifrəni unudanda yenə kodla daxil olub yeni şifrə qoyur. |
| **Proqram** | 5 panel, 2 zal (Auditorium, B3–B4), spikerlər. Hər paneldə Qmeter-ə “Sual ver” düyməsi (link verilibsə). |
| **Mənim proqramım** | İştirakçı panelləri seçir; eyni vaxta düşən panel üçün xəbərdarlıq. |
| **Networking** | Rol + “axtarıram / təklif edirəm” + maraqlar + ortaq panellər üzrə uyğunluq faizi və səbəbləri. Axtarış və rol filtri. |
| **Görüş sorğusu** | Sorğu → qəbul / rədd. Kontaktlar (e-poçt, telefon, LinkedIn) yalnız qəbuldan sonra görünür. Gündə 20 sorğu limiti, bloklama. |
| **QR kart** | Üz-üzə tanışlıqda QR skan → dərhal əlaqə. |
| **FACEMARK paneli** (`/facemark`) | Qeydiyyat sayı, sessiyalara maraq, rollar, maraqlar, networking statistikası; proqram redaktoru (spikerlər, saatlar, Qmeter linkləri). |

## Texniki

Next.js 16 (App Router, server actions) · Drizzle ORM · PostgreSQL (production) / PGlite (lokal, Docker lazım deyil) · Tailwind 4 · Vitest.

```
npm install
npm run dev              # http://localhost:3000, baza ./.data/pglite, kodlar konsola yazılır
npm test                 # matching + giriş + görüş testləri (yaddaşdakı baza)
npm run typecheck
npm run lint
npm run build
DATABASE_URL=pglite:./.data/dev npx tsx scripts/seed-demo.ts   # 8 demo iştirakçı (@demo.invalid)
```

Lokal `next start` (production build) üçün: `APP_SECRET=<32+ simvol> MAIL_TRANSPORT=log`.
FACEMARK paneli: ayrıca giriş `/facemark/login` (giriş adı + şifrə, e-poçt kodu yoxdur). Hesab serverdə yaradılır: `deploy/set-facemark-account.ps1` (şifrə gizli yazılır) və ya konteynerdə `node scripts/staff.mjs set|list|remove`.

Sxem dəyişəndə: `src/db/schema.ts` → `npm run db:generate` → `drizzle/` miqrasiyası. Miqrasiyalar server açılanda avtomatik tətbiq olunur; proqram boş bazada ilk açılışda doldurulur.

## Hazır olmayanlar / FACEMARK-dan gözlənilənlər

1. **Son proqram**: proqram PDF ilə təqdimatda I, II, IV panellərin spikerləri fərqlidir. Hazırda proqram PDF-indəki versiya yüklənib; `/facemark/program`-dan düzəldilir.
2. ~~Hədəf auditoriya sənədi~~: alındı (27 noy). 9 hədəf qrup, prioritet sırası ilə `src/lib/taxonomy.ts`-dədir.
3. ~~Qmeter~~: ümumi link `https://event.qmeter.net/visitor/ufatzt` (`src/lib/event.ts`, `QMETER_URL` ilə dəyişir). Panelə ayrıca link yazılsa, o işləyir.
4. **Qapıda QR check-in**: hələ qərar verilməyib.
5. **Deploy**: domen, server, Resend göndərən ünvanı, Dockerfile/Caddy hələ yoxdur.
   - **IP limitinin etibar sərhədi.** Tətbiq yalnız reverse proxy (Caddy) arxasından açılmalıdır; 3000 portu kənardan açıq olmamalıdır. Proxy `X-Forwarded-For`-a gördüyü ünvanı əlavə edir. Tətbiq müştəri IP-sini bu başlıqda **sağdan** `TRUSTED_PROXY_HOPS`-cu yazıdan götürür (Caddy tək proxy-dirsə: `1`). Soldakı yazıları müştəri özü göndərə bilər, ona görə nəzərə alınmır; `X-Real-IP` də istifadə olunmur. Proxy sayı dəyişsə (məs. Cloudflare + Caddy = 2), bu dəyər də dəyişməlidir.
   - Deploy-dan sonra yoxlama: hər dəfə fərqli e-poçt və fərqli saxta `X-Forwarded-For` başlığı ilə 11 dəfə kod istəyin (e-poçt limiti işə düşməsin deyə). 11-ci sorğu "Çox sayda kod istənildi" cavabı almalıdır. Başlıq limiti keçməyə imkan verirsə, proxy sayı düz deyil.
6. Loqolar (BPF, TZLZ, AIWorks) fayl olaraq hələ əlavə olunmayıb, indi mətn kimi görünür.
