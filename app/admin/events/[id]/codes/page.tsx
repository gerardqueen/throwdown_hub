import { and, eq, isNull, or } from "drizzle-orm";
import { requireEventAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Flash } from "@/components/flash";
import { Empty, SectionTitle } from "@/components/ui";
import { saveCode } from "@/app/actions/admin";
import { gymIncentiveTable } from "@/lib/gym-incentive";
import { fmtDate, money } from "@/lib/format";

export default async function CodesAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { event } = await requireEventAdmin(id);
  const codes = await db.query.discountCodes.findMany({ where: and(eq(schema.discountCodes.orgId, event.orgId), or(eq(schema.discountCodes.eventId, id), isNull(schema.discountCodes.eventId))), with: { gym: true }, orderBy: (c, { desc }) => [desc(c.createdAt)] });
  const gyms = await gymIncentiveTable(id);

  return (
    <div>
      <Flash msg={sp.msg} />
      <form action={saveCode} className="card grid gap-2 p-4 md:grid-cols-7">
        <input type="hidden" name="eventId" value={id} />
        <input name="code" placeholder="CODE (blank = random)" className="input uppercase md:col-span-2" />
        <input name="percentOff" type="number" min={1} max={100} placeholder="% off" className="input" />
        <input name="amountOff" placeholder="or £ off" className="input" />
        <input name="maxUses" type="number" placeholder="Max uses" className="input" />
        <input name="expiresAt" type="datetime-local" className="input" />
        <button className="btn-primary btn-sm">Create code</button>
        <input name="note" placeholder="Note (who it's for)" className="input md:col-span-4" />
        <label className="flex items-center gap-2 text-xs text-chalk-dim md:col-span-3"><input type="checkbox" name="allEvents" /> Valid for every {event.orgId ? "event from this organiser" : "event"}</label>
      </form>

      <SectionTitle>Codes</SectionTitle>
      {codes.length ? (
        <table className="table-th">
          <thead><tr><th>Code</th><th>Discount</th><th>Used</th><th>Scope</th><th>Note</th><th /></tr></thead>
          <tbody>{codes.map((c) => (
            <tr key={c.id}>
              <td className="font-mono font-semibold">{c.code}</td>
              <td>{c.percentOff ? `${c.percentOff}%` : ""}{c.amountOffPence ? ` ${money(c.amountOffPence)}` : ""}</td>
              <td className="font-mono">{c.uses}{c.maxUses != null ? ` / ${c.maxUses}` : ""}</td>
              <td className="text-xs text-chalk-dim">{c.eventId ? "This event" : "All events"}{c.expiresAt ? ` · until ${fmtDate(c.expiresAt)}` : ""}</td>
              <td className="text-xs">{c.gym ? <>Gym reward: <b>{c.gym.name}</b></> : c.note}</td>
              <td className="text-right"><form action={saveCode}><input type="hidden" name="eventId" value={id} /><input type="hidden" name="id" value={c.id} /><button name="delete" value="1" className="text-xs text-chalk-mute hover:text-bad">Delete</button></form></td>
            </tr>
          ))}</tbody>
        </table>
      ) : <Empty>No codes yet.</Empty>}

      <SectionTitle>Gym incentive</SectionTitle>
      <p className="mb-3 text-sm text-chalk-dim">Every 5 athletes a gym enters earns a free-entry code (change the number in Settings). Codes are created automatically — send them to the gym owner.</p>
      {gyms.length ? (
        <table className="table-th">
          <thead><tr><th>Gym</th><th className="text-right">Athletes entered</th><th>Reward codes</th></tr></thead>
          <tbody>{gyms.map((g) => (
            <tr key={g.gym.id}><td className="font-semibold">{g.gym.name}</td><td className="text-right font-mono">{g.athletes}</td><td className="font-mono text-xs">{g.codes.map((c) => `${c.code}${c.uses ? " (used)" : ""}`).join(", ") || "—"}</td></tr>
          ))}</tbody>
        </table>
      ) : <Empty>No gym-affiliated entries yet.</Empty>}
    </div>
  );
}
