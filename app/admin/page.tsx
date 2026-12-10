import Link from "next/link";
import { and, eq, inArray, sql } from "drizzle-orm";
import { adminOrgs, requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Container, PageTitle, Stat, Chip, Empty } from "@/components/ui";
import { Flash } from "@/components/flash";
import { dateRange, money } from "@/lib/format";
import { stripeEnabled } from "@/lib/payments";

export const metadata = { title: "Organiser" };

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ org?: string; msg?: string; show?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/admin");
  const orgs = await adminOrgs(user);
  if (!orgs.length) return <Container><PageTitle title="Organiser" /><Empty>You don't administer any organisation yet.</Empty></Container>;
  const org = orgs.find((o) => o.id === sp.org) ?? orgs[0];

  const events = await db.query.events.findMany({ where: eq(schema.events.orgId, org.id), with: { series: true }, orderBy: (e, { asc }) => [asc(e.startsAt)] });
  const ids = events.map((e) => e.id);
  const regCounts = ids.length ? await db.select({ eventId: schema.registrations.eventId, n: sql<number>`count(*)::int` }).from(schema.registrations)
    .where(and(inArray(schema.registrations.eventId, ids), eq(schema.registrations.status, "CONFIRMED"))).groupBy(schema.registrations.eventId) : [];
  const [rev] = await db.select({ gross: sql<number>`coalesce(sum(${schema.payments.amountPence}),0)::int`, fees: sql<number>`coalesce(sum(${schema.payments.platformFeePence}),0)::int` })
    .from(schema.payments).where(and(eq(schema.payments.orgId, org.id), eq(schema.payments.status, "PAID"), eq(schema.payments.demo, false)));
  const [platform] = user.role === "SUPERADMIN" ? await db.select({ fees: sql<number>`coalesce(sum(${schema.payments.platformFeePence}),0)::int` }).from(schema.payments).where(and(eq(schema.payments.status, "PAID"), eq(schema.payments.demo, false))) : [{ fees: 0 }];
  const pendingJudging = ids.length ? (await db.execute(sql`select count(*)::int as n from scores s join registrations r on r.id = s.registration_id where r.event_id in ${ids} and (s.status = 'SUBMITTED' or s.appeal_status = 'OPEN')`)).rows[0] as { n: number } : { n: 0 };

  const now = new Date();
  const showPast = sp.show === "past";
  const list = events.filter((e) => (showPast ? e.endsAt < now : e.endsAt >= now));
  const count = (id: string) => regCounts.find((r) => r.eventId === id)?.n ?? 0;

  return (
    <Container>
      <PageTitle eyebrow={org.name} title="Events">
        {orgs.length > 1 && (
          <form className="flex gap-2"><select name="org" defaultValue={org.id} className="input">{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select><button className="btn-ghost btn-sm">Switch</button></form>
        )}
        <Link href={`/admin/events/new?org=${org.id}`} className="btn-primary">New event</Link>
      </PageTitle>
      <Flash msg={sp.msg} />
      {!stripeEnabled() && <div className="mb-4 border-l-2 border-warn bg-warn/5 px-4 py-3 text-sm">Payments are in <b>demo mode</b>. Add your Stripe keys to the environment to start taking money — see the README.</div>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Upcoming events" value={events.filter((e) => e.endsAt >= now && e.status !== "DRAFT").length} sub={`${events.filter((e) => e.status === "DRAFT").length} drafts`} />
        <Stat label="Confirmed entries" value={regCounts.reduce((a, r) => a + r.n, 0)} />
        <Stat label="Revenue (live payments)" value={money(rev.gross, { free: false })} sub={org.isHome ? "No platform fee — home organiser" : `Platform fees: ${money(rev.fees, { free: false })}`} />
        {user.role === "SUPERADMIN" ? <Stat label="Platform fees earned" value={money(platform.fees, { free: false })} sub="From other organisers" /> : <Stat label="To judge" value={pendingJudging.n} />}
      </div>
      {user.role === "SUPERADMIN" && pendingJudging.n > 0 && <p className="mt-3 text-sm"><Link href="/judge" className="accent underline">{pendingJudging.n} scores/appeals waiting for judges →</Link></p>}

      <div className="mt-10 flex gap-2">
        <Link href={`/admin?org=${org.id}`} className={`btn-sm ${!showPast ? "btn-primary" : "btn-ghost"}`}>Upcoming & live</Link>
        <Link href={`/admin?org=${org.id}&show=past`} className={`btn-sm ${showPast ? "btn-primary" : "btn-ghost"}`}>Past</Link>
      </div>
      <table className="table-th mt-4">
        <thead><tr><th>Event</th><th>Dates</th><th>Type</th><th>Status</th><th className="text-right">Entries</th><th /></tr></thead>
        <tbody>
          {list.map((e) => (
            <tr key={e.id}>
              <td><Link href={`/admin/events/${e.id}`} className="font-semibold hover:underline">{e.name}</Link><div className="text-xs text-chalk-dim">{e.series?.name}{e.isDemo ? " · sample data" : ""}</div></td>
              <td className="text-chalk-dim">{dateRange(e.startsAt, e.endsAt)}</td>
              <td><Chip>{e.kind === "ONLINE_QUALIFIER" ? "Online" : "In person"}</Chip>{e.entryMode === "INVITE_ONLY" && <span className="ml-1"><Chip tone="warn">Invite</Chip></span>}</td>
              <td><Chip tone={e.status === "PUBLISHED" ? "ok" : e.status === "DRAFT" ? "warn" : "neutral"}>{e.status.toLowerCase()}</Chip></td>
              <td className="text-right font-mono">{count(e.id)}</td>
              <td className="text-right"><Link href={`/admin/events/${e.id}/registrations`} className="btn-ghost btn-sm">Entries</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!list.length && <div className="mt-4"><Empty>No events here.</Empty></div>}
    </Container>
  );
}
