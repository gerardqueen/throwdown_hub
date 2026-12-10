import { and, eq, sql } from "drizzle-orm";
import { requireEventAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Flash } from "@/components/flash";
import { saveDivision } from "@/app/actions/admin";

type Div = typeof schema.divisions.$inferSelect;

function DivisionRow({ d, eventId, count }: { d?: Div; eventId: string; count?: number }) {
  const p = (n: number | null | undefined) => (n != null ? (n / 100).toFixed(2) : "");
  return (
    <form action={saveDivision} className={`card grid gap-2 p-3 md:grid-cols-12 ${d ? "" : "border-dashed"}`}>
      <input type="hidden" name="eventId" value={eventId} />
      {d && <input type="hidden" name="id" value={d.id} />}
      <input name="name" defaultValue={d?.name} placeholder="Division name" required className="input md:col-span-3" />
      <select name="teamSize" defaultValue={d?.teamSize ?? 1} className="input md:col-span-1" title="Team size">{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n === 1 ? "Indiv" : `×${n}`}</option>)}</select>
      <select name="gender" defaultValue={d?.gender ?? "OPEN"} className="input md:col-span-1"><option value="OPEN">Open</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="MIXED">Mixed</option></select>
      <input name="price" defaultValue={p(d?.pricePence)} placeholder="£ price" className="input md:col-span-1" title="Price (£) per entry" />
      <input name="instalmentCount" defaultValue={d?.instalmentCount ?? ""} placeholder="Instal #" className="input md:col-span-1" title="Number of monthly instalments" />
      <input name="instalmentPrice" defaultValue={p(d?.instalmentPence)} placeholder="£/month" className="input md:col-span-1" />
      <input name="capacity" defaultValue={d?.capacity ?? ""} placeholder="Cap" className="input md:col-span-1" title="Capacity (blank = unlimited)" />
      <input name="competesOn" defaultValue={d?.competesOn ?? ""} placeholder="Day" className="input md:col-span-2" title="e.g. Saturday 6 Nov" />
      <input name="sort" defaultValue={d?.sort ?? 0} className="input md:col-span-1" title="Sort order" />
      <div className="grid grid-cols-3 gap-2 md:col-span-4">
        <input name="minAge" defaultValue={d?.minAge ?? ""} placeholder="Min age" className="input" />
        <input name="maxAge" defaultValue={d?.maxAge ?? ""} placeholder="Max age" className="input" />
        <input name="minCombinedAge" defaultValue={d?.minCombinedAge ?? ""} placeholder="Comb. age" className="input" />
      </div>
      <input name="standards" defaultValue={d?.standards ?? ""} placeholder="Standards / description shown to athletes" className="input md:col-span-6" />
      <div className="flex items-center gap-2 md:col-span-2">
        <button className="btn-ghost btn-sm">{d ? "Save" : "Add"}</button>
        {d && <button name="delete" value="1" className="btn-danger btn-sm" disabled={!!count}>Delete</button>}
        {d && <span className="font-mono text-xs text-chalk-dim">{count ?? 0} in</span>}
      </div>
    </form>
  );
}

export default async function DivisionsAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  await requireEventAdmin(id);
  const divs = await db.query.divisions.findMany({ where: eq(schema.divisions.eventId, id), orderBy: (d, { asc }) => [asc(d.sort), asc(d.name)] });
  const counts = await db.select({ d: schema.registrations.divisionId, n: sql<number>`count(*)::int` }).from(schema.registrations)
    .where(and(eq(schema.registrations.eventId, id), eq(schema.registrations.status, "CONFIRMED"))).groupBy(schema.registrations.divisionId);
  return (
    <div>
      <Flash msg={sp.msg} />
      <p className="mb-4 text-sm text-chalk-dim">Prices are per entry (per pair / team for team divisions). Instalments: e.g. 3 × £130 lets teams spread a £390 entry over three months.</p>
      <div className="space-y-2">
        {divs.map((d) => <DivisionRow key={d.id} d={d} eventId={id} count={counts.find((c) => c.d === d.id)?.n} />)}
        <DivisionRow eventId={id} />
      </div>
    </div>
  );
}
