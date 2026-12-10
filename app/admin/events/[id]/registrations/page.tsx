import Link from "next/link";
import { eq } from "drizzle-orm";
import { requireEventAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Flash } from "@/components/flash";
import { Chip, Empty, Stat } from "@/components/ui";
import { fmtDateTime, money } from "@/lib/format";
import { addCompEntry, adminRegistrationAction } from "@/app/actions/admin";

export default async function RegistrationsAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; d?: string; s?: string; q?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { event } = await requireEventAdmin(id);
  const divs = await db.query.divisions.findMany({ where: eq(schema.divisions.eventId, id), orderBy: (d, { asc }) => [asc(d.sort)] });
  let regs = await db.query.registrations.findMany({
    where: eq(schema.registrations.eventId, id),
    with: { captain: true, division: true, gym: true, members: true, discount: true },
    orderBy: (r, { desc }) => [desc(r.createdAt)],
  });
  const all = regs;
  if (sp.d) regs = regs.filter((r) => r.divisionId === sp.d);
  const status = sp.s ?? "CONFIRMED";
  if (status !== "ALL") regs = regs.filter((r) => r.status === status);
  if (sp.q) { const q = sp.q.toLowerCase(); regs = regs.filter((r) => `${r.teamName} ${r.captain.firstName} ${r.captain.lastName} ${r.captain.email} ${r.gym?.name} ${r.members.map((m) => m.name + m.email).join(" ")}`.toLowerCase().includes(q)); }
  const confirmed = all.filter((r) => r.status === "CONFIRMED");
  const athletes = confirmed.reduce((a, r) => a + (divs.find((d) => d.id === r.divisionId)?.teamSize ?? 1), 0);
  const back = `/admin/events/${id}/registrations?${new URLSearchParams(Object.entries({ d: sp.d, s: sp.s, q: sp.q }).filter(([, v]) => v) as [string, string][]).toString()}`;

  return (
    <div>
      <Flash msg={sp.msg} />
      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        <Stat label="Confirmed entries" value={confirmed.length} sub={`${athletes} athletes`} />
        <Stat label="Awaiting payment" value={all.filter((r) => r.status === "PENDING_PAYMENT").length} />
        <Stat label="Collected" value={money(confirmed.reduce((a, r) => a + r.amountPaidPence, 0), { free: false })} />
        <Stat label="Checked in" value={confirmed.filter((r) => r.checkedInAt).length} />
      </div>

      <form className="mb-4 flex flex-wrap gap-2">
        <select name="d" defaultValue={sp.d ?? ""} className="input w-auto"><option value="">All divisions</option>{divs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        <select name="s" defaultValue={status} className="input w-auto">{["CONFIRMED", "PENDING_PAYMENT", "WITHDRAWN", "CANCELLED", "ALL"].map((s) => <option key={s} value={s}>{s.replace("_", " ").toLowerCase()}</option>)}</select>
        <input name="q" defaultValue={sp.q} placeholder="Search name, email, gym" className="input w-64" />
        <button className="btn-ghost btn-sm">Filter</button>
        <a href={`/api/admin/events/${id}/export${sp.d ? `?d=${sp.d}` : ""}`} className="btn-ghost btn-sm ml-auto">Export CSV</a>
      </form>

      {regs.length ? (
        <div className="overflow-x-auto">
          <table className="table-th min-w-[900px]">
            <thead><tr><th>Bib</th><th>Entry</th><th>Division</th><th>Team</th><th>Paid</th><th>Status</th><th /></tr></thead>
            <tbody>
              {regs.map((r) => (
                <tr key={r.id}>
                  <td>
                    <form action={adminRegistrationAction} className="flex gap-1"><input type="hidden" name="eventId" value={id} /><input type="hidden" name="registrationId" value={r.id} /><input type="hidden" name="op" value="bib" /><input type="hidden" name="back" value={back} />
                      <input name="bib" defaultValue={r.bib ?? ""} className="input w-14 px-2 py-1" />
                    </form>
                  </td>
                  <td>
                    <div className="font-semibold">{r.teamName ?? `${r.captain.firstName} ${r.captain.lastName}`}</div>
                    <div className="text-xs text-chalk-dim">{r.captain.email}{r.gym ? ` · ${r.gym.name}` : ""}</div>
                    <div className="text-[11px] text-chalk-mute">{fmtDateTime(r.createdAt)}{r.discount ? ` · code ${r.discount.code}` : ""}{r.invitationId ? " · via invitation" : ""}</div>
                  </td>
                  <td>
                    <form action={adminRegistrationAction} className="flex gap-1"><input type="hidden" name="eventId" value={id} /><input type="hidden" name="registrationId" value={r.id} /><input type="hidden" name="op" value="move" /><input type="hidden" name="back" value={back} />
                      <select name="divisionId" defaultValue={r.divisionId} className="input w-44 px-2 py-1 text-xs">{divs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
                      <button className="btn-ghost btn-sm px-2">Move</button>
                    </form>
                  </td>
                  <td className="text-xs">{r.members.length > 1 ? r.members.map((m) => <div key={m.id} className={m.accepted ? "" : "text-warn"}>{m.name}{m.accepted ? "" : " (pending)"}</div>) : <span className="text-chalk-mute">—</span>}</td>
                  <td className="font-mono text-xs">{money(r.amountPaidPence, { free: false })}{r.plan === "INSTALMENTS" ? <div className="text-chalk-dim">{r.instalmentsPaid}/{r.division.instalmentCount} instal.</div> : null}</td>
                  <td>
                    <Chip tone={r.status === "CONFIRMED" ? "ok" : r.status === "PENDING_PAYMENT" ? "warn" : "bad"}>{r.status.replace("_", " ").toLowerCase()}</Chip>
                    {r.checkedInAt && <div className="mt-1"><Chip tone="accent">Checked in</Chip></div>}
                  </td>
                  <td className="whitespace-nowrap text-right">
                    <form action={adminRegistrationAction} className="inline-flex gap-1">
                      <input type="hidden" name="eventId" value={id} /><input type="hidden" name="registrationId" value={r.id} /><input type="hidden" name="back" value={back} />
                      {r.status === "CONFIRMED" && <button name="op" value="checkin" className="btn-ghost btn-sm px-2">{r.checkedInAt ? "Undo check-in" : "Check in"}</button>}
                      {r.status === "CONFIRMED" && <button name="op" value="withdraw" className="btn-ghost btn-sm px-2">WD</button>}
                      {r.status === "WITHDRAWN" && <button name="op" value="reinstate" className="btn-ghost btn-sm px-2">Reinstate</button>}
                    </form>
                    {r.amountPaidPence > 0 && r.status !== "CANCELLED" && (
                      <details className="relative inline-block">
                        <summary className="btn-danger btn-sm ml-1 cursor-pointer list-none px-2">Refund</summary>
                        <form action={adminRegistrationAction} className="card absolute right-0 z-10 mt-1 grid w-64 gap-2 p-3 text-left">
                          <input type="hidden" name="eventId" value={id} /><input type="hidden" name="registrationId" value={r.id} /><input type="hidden" name="op" value="refund" /><input type="hidden" name="back" value={back} />
                          <span className="text-xs text-chalk-dim">Refunds {money(r.amountPaidPence)} to the card and cancels the entry.</span>
                          <input name="confirm" placeholder="Type REFUND" className="input" />
                          <button className="btn-danger btn-sm">Refund & cancel</button>
                        </form>
                      </details>
                    )}
                    <Link href={`/dashboard/registrations/${r.id}`} className="btn-ghost btn-sm ml-1 px-2">View</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>No entries match.</Empty>}

      <details className="mt-8 card p-4">
        <summary className="cursor-pointer text-xs font-bold uppercase tracking-[.12em]">Add a complimentary entry</summary>
        <form action={addCompEntry} className="mt-3 grid gap-2 md:grid-cols-6">
          <input type="hidden" name="eventId" value={id} />
          <input name="email" type="email" required placeholder="Athlete email" className="input md:col-span-2" />
          <input name="firstName" placeholder="First name (new athletes)" className="input" />
          <input name="lastName" placeholder="Surname" className="input" />
          <select name="divisionId" required className="input">{divs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          <input name="teamName" placeholder="Team name" className="input" />
          <div className="md:col-span-6"><button className="btn-ghost btn-sm">Add free entry</button> <span className="text-xs text-chalk-mute">For sponsors, staff, prize winners. {event.entryMode === "INVITE_ONLY" ? "Bypasses invitations." : ""}</span></div>
        </form>
      </details>
    </div>
  );
}
