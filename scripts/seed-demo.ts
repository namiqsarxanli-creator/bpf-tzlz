/**
 * Demo attendees for a local or staging database (never production).
 *   DATABASE_URL=pglite:./.data/dev npx tsx --tsconfig tsconfig.json scripts/seed-demo.ts
 * All demo e-mails end in @demo.invalid, so they are easy to find and delete.
 */
import { randomBytes } from "node:crypto";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { mkdirSync } from "node:fs";
import { Pool } from "pg";
import * as schema from "../src/db/schema";

const PEOPLE: Array<Partial<schema.User> & { email: string }> = [
  { email: "retail1@demo.invalid", fullName: "Leyla Məmmədova", company: "Demo Market", position: "Satınalma direktoru", role: "retail", seeking: ["products", "logistics", "technology"], offering: ["sales_channel"], interests: ["food_safety", "local_production", "digital"] },
  { email: "retail2@demo.invalid", fullName: "Rauf Həsənli", company: "Şəhər Supermarket", position: "Kateqoriya meneceri", role: "retail", seeking: ["products"], offering: ["sales_channel", "procurement"], interests: ["local_production", "standards"] },
  { email: "producer1@demo.invalid", fullName: "Aynur Quliyeva", company: "Kənd Məhsulları", position: "Təsisçi", role: "producer", seeking: ["sales_channel", "financing", "export"], offering: ["products"], interests: ["local_production", "food_safety", "export"] },
  { email: "supplier1@demo.invalid", fullName: "Elvin Əliyev", company: "Demo Distribusiya", position: "Kommersiya direktoru", role: "producer", seeking: ["sales_channel", "logistics"], offering: ["products", "distribution"], interests: ["logistics", "payments"] },
  { email: "logistics1@demo.invalid", fullName: "Murad Kərimov", company: "Sürətli Logistika", position: "Supply chain direktoru", role: "logistics", seeking: ["technology", "insurance"], offering: ["logistics", "cold_chain"], interests: ["logistics", "digital", "traceability"] },
  { email: "tech1@demo.invalid", fullName: "Nigar Rzayeva", company: "Rəqəm Həllər", position: "CEO", role: "tech", seeking: ["partnership"], offering: ["technology", "cybersecurity"], interests: ["digital", "ecommerce", "traceability"] },
  { email: "finance1@demo.invalid", fullName: "Kamran İsmayılov", company: "Demo Bank", position: "KOB krediti rəhbəri", role: "finance", seeking: ["partnership"], offering: ["financing", "payments"], interests: ["investment", "payments"] },
  { email: "ecom1@demo.invalid", fullName: "Tural Abbasov", company: "Demo Marketpleys", position: "Tərəfdaşlıq meneceri", role: "ecommerce", seeking: ["products", "last_mile"], offering: ["sales_channel"], interests: ["ecommerce", "logistics", "payments"] },
  { email: "assoc1@demo.invalid", fullName: "Günel Səfərova", company: "Demo Ticarət Palatası", position: "Layihə rəhbəri", role: "association", seeking: ["partnership"], offering: ["export", "expertise"], interests: ["export", "investment"] },
  { email: "gov1@demo.invalid", fullName: "Səbinə Novruzova", company: "Demo Agentlik", position: "Şöbə müdiri", role: "government", seeking: ["expertise"], offering: ["regulation"], interests: ["consumer_rights", "competition", "tax_customs"] },
];

async function main() {
  const url = process.env.DATABASE_URL ?? "pglite:./.data/dev";
  if (url.startsWith("postgres") && process.env.ALLOW_DEMO_SEED !== "yes") {
    throw new Error("Refusing to seed a PostgreSQL database without ALLOW_DEMO_SEED=yes");
  }
  let db;
  if (url.startsWith("postgres")) {
    const pool = new Pool({ connectionString: url });
    db = drizzlePg(pool, { schema });
    await migratePg(db, { migrationsFolder: "drizzle" });
  } else {
    const dir = url.slice("pglite:".length);
    mkdirSync(dir, { recursive: true });
    db = drizzlePglite(dir, { schema });
    await migratePglite(db, { migrationsFolder: "drizzle" });
  }
  for (const p of PEOPLE) {
    await db
      .insert(schema.users)
      .values({ cardToken: randomBytes(16).toString("base64url"), profileComplete: true, ...p })
      .onConflictDoUpdate({ target: schema.users.email, set: { ...p } });
  }
  console.log(`demo attendees: ${PEOPLE.length}`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
