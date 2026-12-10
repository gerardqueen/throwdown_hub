/* Runs before `next build` on Vercel (see "vercel-build" in package.json).
 *  1. Applies any pending migrations (safe to run every deploy).
 *  2. Seeds the GRAFT calendar ONLY if the database has no organisations yet.
 * Never wipes data. Skips quietly if DATABASE_URL isn't set yet. */
import { execSync } from "node:child_process";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.warn("[setup] DATABASE_URL not set — skipping database setup. Connect a database and redeploy.");
    return;
  }
  const pool = new Pool({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false } });
  const db = drizzle(pool);
  console.log("[setup] applying migrations…");
  await migrate(db, { migrationsFolder: "db/migrations" });
  const { rows } = await pool.query("select count(*)::int as n from organisations");
  await pool.end();
  if (rows[0].n === 0) {
    console.log("[setup] empty database — seeding GRAFT calendar…");
    execSync("npx tsx db/seed.ts", { stdio: "inherit", env: process.env });
  } else {
    console.log("[setup] database already seeded — leaving data alone.");
  }
}

main().catch((e) => {
  console.error("[setup] failed:", e);
  process.exit(1);
});
