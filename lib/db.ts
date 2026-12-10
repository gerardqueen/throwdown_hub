import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/db/schema";

const g = globalThis as unknown as { __thPool?: Pool };

function makePool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set — copy .env.example to .env and fill it in.");
  const needsSsl = /sslmode=require|neon\.tech|supabase\.co|render\.com|railway/.test(url);
  return new Pool({ connectionString: url, max: 5, ssl: needsSsl ? { rejectUnauthorized: false } : undefined });
}

export const pool = g.__thPool ?? makePool();
if (process.env.NODE_ENV !== "production") g.__thPool = pool;

export const db = drizzle(pool, { schema });
export { schema };
