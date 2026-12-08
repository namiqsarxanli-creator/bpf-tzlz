// One-off helper: prints SQL that brings an existing programme in line with SEED_PROGRAM
// (the seed only fills an empty table). Panels are matched by code, breaks by start time,
// so ids and attendees' picks stay. Run: npx tsx scripts/program-sql.ts > program.sql
import { SEED_PROGRAM } from "../src/db/seed";

const q = (s: string) => `$q$${s}$q$`;
const out: string[] = ["begin;"];
for (const i of SEED_PROGRAM) {
  const set = [
    `title=${q(i.title)}`,
    `title_en=${q(i.titleEn ?? "")}`,
    `title_ru=${q(i.titleRu ?? "")}`,
    `hall=${q(i.hall ?? "")}`,
    `starts_at=${q(i.startsAt)}`,
    `ends_at=${q(i.endsAt)}`,
    `speakers=${q(JSON.stringify(i.speakers ?? []))}::jsonb`,
    "updated_at=now()",
  ].join(", ");
  if (i.kind === "session") {
    out.push(`update program_items set ${set} where kind='session' and code=${q(i.code ?? "")} and deleted_at is null;`);
  } else {
    // a break that already exists at this start time is updated; a new one is added once
    out.push(`update program_items set ${set} where kind='other' and starts_at=${q(i.startsAt)} and deleted_at is null;`);
    out.push(
      `insert into program_items (kind, title, title_en, title_ru, hall, starts_at, ends_at) select 'other', ${q(i.title)}, ${q(i.titleEn ?? "")}, ${q(i.titleRu ?? "")}, ${q(i.hall ?? "")}, ${q(i.startsAt)}, ${q(i.endsAt)} where not exists (select 1 from program_items where kind='other' and starts_at=${q(i.startsAt)} and deleted_at is null);`,
    );
  }
}
out.push("commit;");
console.log(out.join("\n"));
