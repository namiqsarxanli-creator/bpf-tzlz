ALTER TABLE "program_items" ADD COLUMN "title_ru" text DEFAULT '' NOT NULL;--> statement-breakpoint
-- Russian titles for the seeded programme; a title FACEMARK already set is kept.
UPDATE "program_items" SET "title_ru" = v.ru FROM (VALUES
  ('Qeydiyyat və qəhvə fasiləsi', 'Регистрация и кофе-брейк'),
  ('Bədii hissə', 'Художественная часть'),
  ('Açılış nitqləri', 'Вступительные речи'),
  ('Dövlət-biznes dialoqu', 'Диалог государства и бизнеса'),
  ('Nahar fasiləsi', 'Обеденный перерыв'),
  ('Beynəlxalq təcrübə', 'Международный опыт'),
  ('Dövlət və özəl satınalmalarda yeni çağırışlar', 'Новые вызовы в государственных и частных закупках'),
  ('Qəhvə fasiləsi', 'Кофе-брейк'),
  ('Pərakəndə ticarətin strateji əhəmiyyəti və mövcud çağırışları', 'Стратегическое значение розничной торговли и текущие вызовы'),
  ('Təchizat zəncirində rəqəmsal transformasiya və innovasiyalar', 'Цифровая трансформация и инновации в цепочке поставок')
) AS v(az, ru) WHERE "program_items"."title" = v.az AND "program_items"."title_ru" = '';
