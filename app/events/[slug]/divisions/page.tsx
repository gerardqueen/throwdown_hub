import { notFound } from "next/navigation";
import { getEventBySlug } from "@/lib/queries";
import { money } from "@/lib/format";
import { Chip } from "@/components/ui";
import { db, schema } from "@/lib/db";
import { and, eq, inArray, sql } from "drizzle-orm";

const teamLabel = (n: number) => (n === 1 ? "Individual" : n === 2 ? "Pair" : `Team of ${n}`);

export default async function Divisions({ params }: { params: Promise<{ slug: string }> }) {
  const e = await getEventBySlug((await params).slug);
  if (!e) notFound();
  const counts = await db
    .select({ divisionId: schema.registrations.divisionId, n: sql<number>`count(*)::int` })
    .from(schema.registrations)
    .where(and(eq(schema.registrations.eventId, e.id), inArray(schema.registrations.status, ["CONFIRMED"])))
    .groupBy(schema.registrations.divisionId);
  const countOf = (id: string) => counts.find((c) => c.divisionId === id)?.n ?? 0;

  return (
    <div className="grid gap-px overflow-hidden border border-ink-600 bg-ink-600 md:grid-cols-2">
      {e.divisions.map((d) => {
        const taken = countOf(d.id);
        const full = d.capacity != null && taken >= d.capacity;
        return (
          <div key={d.id} className="bg-ink-800 p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="h-display text-2xl">{d.name}</h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Chip>{teamLabel(d.teamSize)}</Chip>
                  {d.gender !== "OPEN" && <Chip>{d.gender === "MIXED" ? "Mixed" : d.gender === "MALE" ? "Male" : "Female"}</Chip>}
                  {d.minAge != null && <Chip>{d.maxAge != null ? `Age ${d.minAge}–${d.maxAge}` : `${d.minAge}+`}</Chip>}
                  {d.minCombinedAge != null && <Chip>Combined {d.minCombinedAge}+</Chip>}
                  {d.competesOn && <Chip tone="accent">{d.competesOn}</Chip>}
                  {full && <Chip tone="bad">Sold out</Chip>}
                </div>
              </div>
              <div className="text-right">
                <div className="font-display text-2xl font-black">{d.pricePence ? money(d.pricePence) : e.entryMode === "INVITE_ONLY" ? "TBC" : "Free"}</div>
                {d.teamSize > 1 && d.pricePence > 0 && <div className="text-[11px] text-chalk-dim">per {d.teamSize === 2 ? "pair" : "team"}</div>}
                {d.instalmentCount && d.instalmentPence && <div className="text-[11px] text-chalk-dim">or {d.instalmentCount} × {money(d.instalmentPence)}</div>}
              </div>
            </div>
            {d.standards && <p className="mt-3 text-sm leading-relaxed text-chalk/75">{d.standards}</p>}
            <div className="mt-3 font-mono text-[11px] text-chalk-mute">{taken} registered{d.capacity ? ` / ${d.capacity}` : ""}</div>
          </div>
        );
      })}
    </div>
  );
}
