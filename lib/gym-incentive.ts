import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { randomBytes } from "node:crypto";

// GRAFT's gym incentive: for every N athletes a gym enters into an event,
// that gym earns one free entry code for the same event.

export async function gymAthleteCounts(eventId: string) {
  const rows = await db
    .select({ gymId: schema.registrations.gymId, athletes: sql<number>`sum(${schema.divisions.teamSize})::int` })
    .from(schema.registrations)
    .innerJoin(schema.divisions, eq(schema.divisions.id, schema.registrations.divisionId))
    .where(and(eq(schema.registrations.eventId, eventId), eq(schema.registrations.status, "CONFIRMED"), sql`${schema.registrations.gymId} is not null`))
    .groupBy(schema.registrations.gymId);
  return rows as { gymId: string; athletes: number }[];
}

export async function checkGymIncentive(eventId: string, gymId: string) {
  const ev = await db.query.events.findFirst({ where: eq(schema.events.id, eventId), with: { org: true } });
  if (!ev) return;
  const every = ev.org.gymIncentiveEvery;
  if (!every || every < 1) return;
  const counts = await gymAthleteCounts(eventId);
  const athletes = counts.find((c) => c.gymId === gymId)?.athletes ?? 0;
  const earned = Math.floor(athletes / every);
  const issued = await db.$count(schema.discountCodes, and(eq(schema.discountCodes.eventId, eventId), eq(schema.discountCodes.gymId, gymId)));
  for (let i = issued; i < earned; i++) {
    await db.insert(schema.discountCodes).values({
      orgId: ev.orgId, eventId, gymId, percentOff: 100, maxUses: 1,
      code: `GYM-${randomBytes(3).toString("hex").toUpperCase()}`,
      note: `Gym incentive — ${every} athletes entered`,
    });
  }
}

export async function gymIncentiveTable(eventId: string) {
  const counts = await gymAthleteCounts(eventId);
  if (!counts.length) return [];
  const gyms = await db.query.gyms.findMany({ where: inArray(schema.gyms.id, counts.map((c) => c.gymId)) });
  const codes = await db.query.discountCodes.findMany({ where: and(eq(schema.discountCodes.eventId, eventId), sql`${schema.discountCodes.gymId} is not null`) });
  return counts
    .map((c) => ({ gym: gyms.find((g) => g.id === c.gymId)!, athletes: c.athletes, codes: codes.filter((x) => x.gymId === c.gymId) }))
    .sort((a, b) => b.athletes - a.athletes);
}
