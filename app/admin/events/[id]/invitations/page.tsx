import { eq, inArray, ne } from "drizzle-orm";
import { requireEventAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Flash } from "@/components/flash";
import { Chip, Empty, SectionTitle } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { issueInvitations, saveInviteRule } from "@/app/actions/admin";

export default async function InvitationsAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { event } = await requireEventAdmin(id);
  const divs = await db.query.divisions.findMany({ where: eq(schema.divisions.eventId, id), orderBy: (d, { asc }) => [asc(d.sort)] });
  const rules = divs.length ? await db.query.inviteRules.findMany({ where: inArray(schema.inviteRules.fromDivisionId, divs.map((d) => d.id)), with: { fromDivision: true, toDivision: { with: { event: true } } } }) : [];
  const finalsEvents = await db.query.events.findMany({ where: ne(schema.events.id, id), with: { divisions: { orderBy: (d, { asc }) => [asc(d.sort)] } }, orderBy: (e, { asc }) => [asc(e.startsAt)] });
  const candidates = finalsEvents.filter((e) => e.orgId === event.orgId && e.startsAt > event.startsAt && e.kind === "IN_PERSON");
  const targets = [...new Map(rules.map((r) => [r.toDivision.eventId, r.toDivision.event])).values()];
  const sent = await db.query.invitations.findMany({ where: eq(schema.invitations.fromEventId, id), with: { toDivision: true, sourceReg: { with: { captain: true } } }, orderBy: (i, { asc }) => [asc(i.rank)] });
  const incoming = await db.query.invitations.findMany({ where: eq(schema.invitations.toEventId, id), with: { toDivision: true, sourceReg: { with: { captain: true } } } });

  return (
    <div>
      <Flash msg={sp.msg} />
      <p className="mb-6 max-w-3xl text-sm text-chalk-dim">
        Map qualifier placings to finals divisions (e.g. places 1–10 → Elite, 11–30 → RX). Running invitations emails each athlete; anyone who doesn't accept and pay within {event.inviteExpiryDays} days is expired and the next athlete is invited automatically. If an upper tier has a free place, the best-placed athlete from the tier below is moved up.
        Only judged scores count — clear the judging queue first.
      </p>

      <SectionTitle>Qualifying rules</SectionTitle>
      <div className="space-y-2">
        {rules.map((r) => (
          <form key={r.id} action={saveInviteRule} className="card flex flex-wrap items-center gap-2 p-3 text-sm">
            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="id" value={r.id} />
            <input type="hidden" name="fromDivisionId" value={r.fromDivisionId} /><input type="hidden" name="toDivisionId" value={r.toDivisionId} />
            <span className="font-semibold">{r.fromDivision.name}</span> places
            <input name="fromRank" defaultValue={r.fromRank} className="input w-16 px-2 py-1" /> to <input name="toRank" defaultValue={r.toRank} className="input w-16 px-2 py-1" />
            → <span className="font-semibold">{r.toDivision.name}</span> <span className="text-chalk-dim">at {r.toDivision.event.name}</span>
            <span className="ml-auto flex gap-2"><button className="btn-ghost btn-sm">Save</button><button name="delete" value="1" className="btn-danger btn-sm">×</button></span>
          </form>
        ))}
        {!rules.length && <Empty>No rules yet.</Empty>}
        {candidates.length > 0 && divs.length > 0 && (
          <form action={saveInviteRule} className="card flex flex-wrap items-center gap-2 border-dashed p-3 text-sm">
            <input type="hidden" name="eventId" value={id} />
            <select name="fromDivisionId" className="input w-auto">{divs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            places <input name="fromRank" defaultValue={1} className="input w-16 px-2 py-1" /> to <input name="toRank" defaultValue={20} className="input w-16 px-2 py-1" /> →
            <select name="toDivisionId" className="input w-auto">{candidates.map((e) => <optgroup key={e.id} label={e.name}>{e.divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</optgroup>)}</select>
            <button className="btn-ghost btn-sm">Add rule</button>
          </form>
        )}
      </div>

      {targets.length > 0 && (
        <div className="mt-6 flex flex-wrap gap-2">
          {targets.map((t) => (
            <form key={t.id} action={issueInvitations}><input type="hidden" name="eventId" value={id} /><input type="hidden" name="toEventId" value={t.id} /><button className="btn-primary">Run invitations → {t.name}</button></form>
          ))}
        </div>
      )}

      {sent.length > 0 && (
        <>
          <SectionTitle>Invitations sent ({sent.length})</SectionTitle>
          <table className="table-th">
            <thead><tr><th>Rank</th><th>Athlete / team</th><th>Finals division</th><th>Status</th><th>Expires</th></tr></thead>
            <tbody>{sent.map((i) => (
              <tr key={i.id}>
                <td className="font-mono">{i.rank}</td>
                <td>{i.sourceReg.teamName ?? `${i.sourceReg.captain.firstName} ${i.sourceReg.captain.lastName}`}</td>
                <td>{i.toDivision.name}</td>
                <td><Chip tone={i.status === "ACCEPTED" ? "ok" : i.status === "PENDING" ? "warn" : "neutral"}>{i.status.toLowerCase()}</Chip></td>
                <td className="text-xs text-chalk-dim">{fmtDateTime(i.expiresAt)}</td>
              </tr>
            ))}</tbody>
          </table>
        </>
      )}

      {incoming.length > 0 && (
        <>
          <SectionTitle>Incoming invitations ({incoming.filter((i) => i.status === "ACCEPTED").length} accepted / {incoming.length})</SectionTitle>
          <div className="grid gap-1 text-sm sm:grid-cols-2">{incoming.map((i) => <div key={i.id} className="flex justify-between border-b border-ink-700 py-1"><span>{i.sourceReg.teamName ?? `${i.sourceReg.captain.firstName} ${i.sourceReg.captain.lastName}`} <span className="text-chalk-dim">· {i.toDivision.name}</span></span><Chip tone={i.status === "ACCEPTED" ? "ok" : i.status === "PENDING" ? "warn" : "neutral"}>{i.status.toLowerCase()}</Chip></div>)}</div>
        </>
      )}
    </div>
  );
}
