// FACEMARK panel accounts, run inside the app container on the server:
//   echo '{"login":"...","name":"...","password":"..."}' | node scripts/staff.mjs set
//   node scripts/staff.mjs list
//   node scripts/staff.mjs remove <login>
// "set" creates the account or changes its name/password; a new password signs it out everywhere.
// The password comes on stdin (never as an argument, never printed) and is stored as scrypt,
// in the same format the app checks (src/lib/auth.ts).
import { randomBytes, scrypt } from "node:crypto";
import pg from "pg";

const cmd = process.argv[2];
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });

const hash = (password) =>
  new Promise((resolve, reject) => {
    const salt = randomBytes(16);
    scrypt(password.normalize("NFKC"), salt, 32, { N: 16384, r: 8, p: 1 }, (err, key) =>
      err ? reject(err) : resolve(`scrypt$16384$${salt.toString("base64url")}$${key.toString("base64url")}`),
    );
  });

async function readStdin() {
  let s = "";
  for await (const c of process.stdin) s += c;
  return s.replace(/^﻿/, "").trim();
}

await db.connect();
try {
  if (cmd === "set") {
    const input = JSON.parse(await readStdin());
    const login = String(input.login ?? "").trim().toLowerCase();
    const name = String(input.name ?? "").trim().slice(0, 120);
    const role = input.role === "admin" ? "admin" : "organiser";
    const password = String(input.password ?? "");
    if (!/^[a-z0-9._@-]{3,120}$/.test(login)) throw new Error("login: 3-120 characters, letters, digits, . _ @ -");
    if (password.length < 10) throw new Error("password: at least 10 characters");
    const ph = await hash(password);
    // One transaction: a sign-in racing this change either finishes before it (and its session is
    // deleted below) or waits for it and sees the new hash (src/lib/staff.ts createStaffSession).
    await db.query("begin");
    const r = await db.query(
      `insert into staff_accounts (login, name, role, password_hash) values ($1, $2, $3, $4)
       on conflict (login) do update set name = excluded.name, role = excluded.role, password_hash = excluded.password_hash,
         failed_logins = 0, locked_until = null
       returning id, (xmax = 0) as created`,
      [login, name, role, ph],
    );
    await db.query("delete from staff_sessions where staff_id = $1", [r.rows[0].id]);
    await db.query("commit");
    console.log(`${r.rows[0].created ? "created" : "updated"}: ${login} (${role})`);
  } else if (cmd === "list") {
    const r = await db.query("select login, name, role, last_login_at from staff_accounts order by login");
    for (const s of r.rows) console.log(`${s.login}\t${s.role}\t${s.name}\tlast sign-in: ${s.last_login_at?.toISOString() ?? "never"}`);
    if (!r.rows.length) console.log("no accounts");
  } else if (cmd === "remove") {
    const login = String(process.argv[3] ?? "").trim().toLowerCase();
    const r = await db.query("delete from staff_accounts where login = $1", [login]);
    console.log(r.rowCount ? `removed: ${login}` : `not found: ${login}`);
  } else {
    console.log("usage: node scripts/staff.mjs set|list|remove <login>");
    process.exitCode = 2;
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await db.end();
}
