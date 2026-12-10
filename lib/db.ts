import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/db/schema";

const g = globalThis as unknown as { __thPool?: Pool };

function makePool() {
  const url = process.env.DATABASE_URL;
  if (!url) console.warn("[db] DATABASE_URL is not set — database calls will fail until it is configured.");
  const needsSsl = !!url && !/localhost|127\.0\.0\.1/.test(url);
  return new Pool({ connectionString: url, max: 5, ssl: needsSsl ? { rejectUnauthorized: false } : undefined });
}

export const pool = g.__thPool ?? makePool();
if (process.env.NODE_ENV !== "production") g.__thPool = pool;

export const db = drizzle(pool, { schema });
export { schema };
