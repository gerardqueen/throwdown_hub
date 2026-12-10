import "server-only";
import { cache } from "react";
import { and, asc, desc, eq, gte, lt, ne } from "drizzle-orm";
import { db, schema } from "./db";

export const getEventBySlug = cache(async (slug: string) => {
  return db.query.events.findFirst({
    where: eq(schema.events.slug, slug),
    with: {
      series: true,
      org: true,
      divisions: { orderBy: (d, { asc }) => [asc(d.sort), asc(d.name)] },
      workouts: { orderBy: (w, { asc }) => [asc(w.sort), asc(w.name)] },
      faqs: { orderBy: (f, { asc }) => [asc(f.sort)] },
      scheduleItems: { orderBy: (x, { asc }) => [asc(x.startsAt)] },
    },
  });
});

export type FullEvent = NonNullable<Awaited<ReturnType<typeof getEventBySlug>>>;

export async function listEvents(opts: { when?: "upcoming" | "past" | "all"; seriesId?: string; includeDrafts?: boolean; limit?: number } = {}) {
  const now = new Date();
  const conds = [];
  if (!opts.includeDrafts) conds.push(ne(schema.events.status, "DRAFT"));
  if (opts.when === "upcoming") conds.push(gte(schema.events.endsAt, now));
  if (opts.when === "past") conds.push(lt(schema.events.endsAt, now));
  if (opts.seriesId) conds.push(eq(schema.events.seriesId, opts.seriesId));
  return db.query.events.findMany({
    where: conds.length ? and(...conds) : undefined,
    with: { series: true, divisions: { columns: { pricePence: true, teamSize: true } } },
    orderBy: opts.when === "past" ? [desc(schema.events.startsAt)] : [asc(schema.events.startsAt)],
    limit: opts.limit,
  });
}

export async function listSeries() {
  return db.query.series.findMany({ orderBy: (s, { asc }) => [asc(s.sort)] });
}

export function isPublicEvent(e: { status: string }) {
  return e.status !== "DRAFT";
}
