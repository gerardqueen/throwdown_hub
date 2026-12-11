/* Runs before `next build` on Vercel (see "vercel-build" in package.json).
 *  1. Applies any pending migrations (safe to run every deploy).
 *  2. Seeds the GRAFT calendar ONLY if the database has no organisations yet.
 * Never wipes data. Skips quietly if DATABASE_URL isn't set yet. */
import { execSync } from "node:child_process";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { SERIES_BRAND, EVENT_IMAGES } from "./brand";
import { applyScorecardExamples } from "./apply-scorecard-examples";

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
  // Fill in brand images where none are set yet (never overwrites an organiser's choice)
  for (const [slug, b] of Object.entries(SERIES_BRAND)) {
    await pool.query("update series set image_url = coalesce(image_url, $1), logo_url = coalesce(logo_url, $2) where slug = $3", [b.imageUrl, b.logoUrl, slug]);
  }
  for (const [slug, url] of Object.entries(EVENT_IMAGES)) {
    await pool.query("update events set hero_image_url = $1 where slug = $2 and hero_image_url is null", [url, slug]);
  }
  await applyScorecardExamples(pool);
  await pool.end();
  if (rows[0].n === 0) {
    console.log("[setup] empty database — seeding GRAFT calendar…");
    execSync("npx tsx db/seed.ts", { stdio: "inherit", env: process.env });
    const p2 = new Pool({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false } });
    await applyScorecardExamples(p2);
    await p2.end();
  } else {
    console.log("[setup] database already seeded — leaving data alone.");
  }
}

main().catch((e) => {
  console.error("[setup] failed:", e);
  process.exit(1);
});
