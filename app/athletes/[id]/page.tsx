import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, inArray, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Container, Empty, SectionTitle } from "@/components/ui";
import { dateRange, ordinal } from "@/lib/format";
import { placingFor } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export default async function AthletePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await db.query.users.findFirst({ where: eq(schema.users.id, id), with: { gym: true } });
  if (!u) notFound();
  const memberRegIds = (await db.query.teamMembers.findMany({ where: eq(schema.teamMembers.userId, u.id), columns: { registrationId: true } })).map((m) => m.registrationId);
  const regs = await db.query.registrations.findMany({
    where: and(or(eq(schema.registrations.captainId, u.id), memberRegIds.length ? inArray(schema.registrations.id, memberRegIds) : undefined), eq(schema.registrations.status, "CONFIRMED")),
    with: { event: true, division: true },
  });
  const now = new Date();
  const past = regs.filter((r) => r.event.endsAt < now && r.event.status !== "DRAFT").sort((a, b) => b.event.startsAt.getTime() - a.event.startsAt.getTime());
  const upcoming = regs.filter((r) => r.event.endsAt >= now && r.event.status !== "DRAFT");
  const results = await Promise.all(past.map(async (r) => ({ r, p: await placingFor(r.id) })));
  const podiums = results.filter((x) => x.p?.rank && x.p.rank <= 3).length;

  return (
    <Container className="max-w-4xl">
      <div className="mt-12 flex items-center gap-6">
        <div className="grid h-24 w-24 place-items-center bg-signal font-display text-5xl font-black text-ink">{u.firstName[0]}{u.lastName[0]}</div>
        <div>
          <h1 className="h-display text-6xl">{u.firstName} {u.lastName}</h1>
          <div className="mt-1 font-mono text-xs uppercase tracking-[.14em] text-chalk-dim">{[u.gym?.name, u.nation].filter(Boolean).join(" · ")}{u.instagram && <> · <a href={`https://instagram.com/${u.instagram}`} className="hover:text-chalk">@{u.instagram}</a></>}</div>
        </div>
      </div>
      <div className="mt-8 grid grid-cols-3 gap-px border border-ink-600 bg-ink-600">
        {[["Competitions", past.length], ["Podiums", podiums], ["Upcoming", upcoming.length]].map(([l, v]) => (
          <div key={l as string} className="bg-ink-800 p-4"><div className="eyebrow">{l}</div><div className="font-display text-4xl font-black">{v}</div></div>
        ))}
      </div>
      {upcoming.length > 0 && (<><SectionTitle>Competing next</SectionTitle><div className="grid gap-2">{upcoming.map((r) => (
        <Link key={r.id} href={`/events/${r.event.slug}`} className="card flex justify-between p-4 hover:border-chalk-mute"><span className="font-semibold">{r.event.name}</span><span className="text-sm text-chalk-dim">{r.division.name} · {dateRange(r.event.startsAt, r.event.endsAt)}</span></Link>
      ))}</div></>)}
      <SectionTitle>Results</SectionTitle>
      {results.length ? (
        <table className="table-th">
          <thead><tr><th>Place</th><th>Event</th><th>Division</th><th>Date</th></tr></thead>
          <tbody>{results.map(({ r, p }) => (
            <tr key={r.id}>
              <td className="font-display text-2xl font-black">{p?.rank ? ordinal(p.rank) : "—"}<span className="ml-1 font-mono text-[10px] font-normal text-chalk-mute">{p ? `/${p.field}` : ""}</span></td>
              <td><Link href={`/events/${r.event.slug}/leaderboard?d=${r.divisionId}`} className="hover:underline">{r.event.name}</Link>{r.teamName && <div className="text-xs text-chalk-dim">{r.teamName}</div>}</td>
              <td className="text-chalk-dim">{r.division.name}</td>
              <td className="text-chalk-dim">{dateRange(r.event.startsAt, r.event.endsAt)}</td>
            </tr>
          ))}</tbody>
        </table>
      ) : <Empty>No results yet.</Empty>}
    </Container>
  );
}
