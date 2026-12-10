import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "./db";
export { regState } from "./reg-state";

export async function findOrCreateGym(name: string | null | undefined) {
  const n = (name ?? "").trim();
  if (!n) return null;
  const existing = await db.query.gyms.findFirst({ where: sql`lower(${schema.gyms.name}) = lower(${n})` });
  if (existing) return existing.id;
  const [g] = await db.insert(schema.gyms).values({ name: n }).onConflictDoNothing().returning();
  return g?.id ?? (await db.query.gyms.findFirst({ where: eq(schema.gyms.name, n) }))?.id ?? null;
}

export async function validateCode(orgId: string, eventId: string, raw: string | null | undefined) {
  const code = (raw ?? "").trim().toUpperCase();
  if (!code) return { code: null as null | typeof schema.discountCodes.$inferSelect };
  const c = await db.query.discountCodes.findFirst({ where: eq(schema.discountCodes.code, code) });
  if (!c || c.orgId !== orgId || (c.eventId && c.eventId !== eventId)) return { error: "That discount code isn't valid for this event." };
  if (c.expiresAt && c.expiresAt < new Date()) return { error: "That discount code has expired." };
  if (c.maxUses != null && c.uses >= c.maxUses) return { error: "That discount code has already been used." };
  return { code: c };
}

export function applyDiscount(price: number, c: typeof schema.discountCodes.$inferSelect | null) {
  if (!c) return price;
  let p = price;
  if (c.percentOff) p = Math.round(p * (1 - c.percentOff / 100));
  if (c.amountOffPence) p -= c.amountOffPence;
  return Math.max(0, p);
}

