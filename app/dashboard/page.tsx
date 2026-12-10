import Link from "next/link";
import { and, eq, inArray, or } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Container, Chip, Empty, Notice, Tabs } from "@/components/ui";
import { ageOn, dateRange, fmtDateTime, money, ordinal } from "@/lib/format";
import { placingFor } from "@/lib/leaderboard";
import { logout } from "@/app/actions/auth";

export const metadata = { title: "My dashboard" };
export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ tab?: string; saved?: string; withdrawn?: string; declined?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/dashboard");
  const tab = sp.tab ?? "current";

  // Registrations I captain or am a team member of
  const memberRegIds = (await db.query.teamMembers.findMany({ where: eq(schema.teamMembers.userId, user.id), columns: { registrationId: true } })).map((m) => m.registrationId);
  const regs = await db.query.registrations.findMany({
    where: and(
      or(eq(schema.registrations.captainId, user.id), memberRegIds.length ? inArray(schema.registrations.id, memberRegIds) : undefined),
      inArray(schema.registrations.status, ["CONFIRMED", "PENDING_PAYMENT", "WITHDRAWN"]),
    ),
    with: { event: { with: { series: true } }, division: true, heatSlots: { with: { heat: true } } },
  });
  const now = new Date();
  const current = regs.filter((r) => r.event.endsAt >= now).sort((a, b) => a.event.startsAt.getTime() - b.event.startsAt.getTime());
  const past = regs.filter((r) => r.event.endsAt < now && r.status !== "PENDING_PAYMENT").sort((a, b) => b.event.startsAt.getTime() - a.event.startsAt.getTime());

  const invites = await db.query.invitations.findMany({
    where: inArray(schema.invitations.sourceRegId, regs.filter((r) => r.captainId === user.id).map((r) => r.id).concat("__none__")),
    with: { toEvent: true, toDivision: true },
    orderBy: (i, { desc }) => [desc(i.createdAt)],
  });
  const pendingInvites = invites.filter((i) => i.status === "PENDING" && i.expiresAt > now);

  const pastWithPlacing = tab === "past" ? await Promise.all(past.map(async (r) => ({ r, p: await placingFor(r.id) }))) : [];

  return (
    <Container>
      <section className="mt-10 flex flex-wrap items-end justify-between gap-6 border-b border-ink-600 pb-8">
        <div className="flex items-center gap-5">
          <div className="grid h-20 w-20 place-items-center bg-signal font-display text-4xl font-black text-ink">{user.firstName[0]}{user.lastName[0]}</div>
          <div>
            <h1 className="h-display text-5xl md:text-6xl">{user.firstName} {user.lastName}</h1>
            <div className="mt-1 font-mono text-xs uppercase tracking-[.14em] text-chalk-dim">{user.gym?.name ?? "No gym set"}{user.nation ? ` · ${user.nation}` : ""}</div>
          </div>
        </div>
        <div className="flex flex-wrap gap-6 text-sm">
          <div><div className="eyebrow">Age</div><div className="font-display text-2xl font-black">{ageOn(user.dob, now) ?? "—"}</div></div>
          <div><div className="eyebrow">Height</div><div className="font-display text-2xl font-black">{user.heightCm ? `${user.heightCm}cm` : "—"}</div></div>
          <div><div className="eyebrow">Weight</div><div className="font-display text-2xl font-black">{user.weightKg ? `${user.weightKg}kg` : "—"}</div></div>
          <div className="flex items-end gap-2">
            <Link href="/dashboard/profile" className="btn-ghost btn-sm">Edit profile</Link>
            <Link href={`/athletes/${user.id}`} className="btn-ghost btn-sm">Public profile</Link>
            <form action={logout}><button className="btn-ghost btn-sm">Log out</button></form>
          </div>
        </div>
      </section>

      <div className="mt-6 space-y-2">
        {sp.saved && <Notice tone="ok">Profile saved.</Notice>}
        {sp.withdrawn && <Notice>You've withdrawn from that event.</Notice>}
        {sp.declined && <Notice>Invitation declined — the place has passed to the next athlete.</Notice>}
        {pendingInvites.length > 0 && tab !== "invitations" && (
          <Notice tone="warn">You have {pendingInvites.length} finals invitation{pendingInvites.length > 1 ? "s" : ""} waiting. <Link href="/dashboard?tab=invitations" className="underline">Respond now</Link></Notice>
        )}
      </div>

      <div className="mt-6">
        <Tabs active={tab} items={[
          { key: "current", href: "/dashboard", label: `Current (${current.length})` },
          { key: "past", href: "/dashboard?tab=past", label: `Past (${past.length})` },
          { key: "invitations", href: "/dashboard?tab=invitations", label: `Invitations${pendingInvites.length ? ` (${pendingInvites.length})` : ""}` },
        ]} />
      </div>

      <div className="mt-6 grid gap-3">
        {tab === "current" && (current.length ? current.map((r) => {
          const myHeat = r.heatSlots.map((s) => ({ ...s.heat, lane: s.lane })).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0];
          return (
            <Link key={r.id} href={`/dashboard/registrations/${r.id}`} className="card group flex flex-wrap items-center justify-between gap-4 p-5 hover:border-chalk-mute" style={{ ["--accent" as string]: r.event.series?.accent ?? "#2F91F5" }}>
              <div>
                <div className="font-mono text-[11px] uppercase tracking-[.14em] accent">{r.event.series?.name ?? "Event"} · {dateRange(r.event.startsAt, r.event.endsAt)}</div>
                <div className="h-display mt-1 text-3xl">{r.event.name}</div>
                <div className="mt-1 text-sm text-chalk-dim">{r.division.name}{r.teamName ? ` · ${r.teamName}` : ""}{myHeat ? ` · ${myHeat.name}, lane ${myHeat.lane} — ${fmtDateTime(myHeat.startsAt)}` : ""}</div>
              </div>
              <div className="flex items-center gap-2">
                {r.status === "PENDING_PAYMENT" ? <Chip tone="warn">Payment due {money(r.amountDuePence)}</Chip> : r.status === "WITHDRAWN" ? <Chip tone="bad">Withdrawn</Chip> : <Chip tone="ok">Confirmed</Chip>}
                {r.captainId !== user.id && <Chip>Team member</Chip>}
                <span className="btn-ghost btn-sm">Manage →</span>
              </div>
            </Link>
          );
        }) : <Empty>No upcoming competitions. <Link href="/events" className="accent underline">Find one</Link>.</Empty>)}

        {tab === "past" && (pastWithPlacing.length ? pastWithPlacing.map(({ r, p }) => (
          <Link key={r.id} href={`/events/${r.event.slug}/leaderboard?d=${r.divisionId}`} className="card flex items-center gap-5 p-5 hover:border-chalk-mute">
            <div className="w-20 text-center">
              {p?.rank ? <><div className="font-display text-5xl font-black leading-none">{p.rank}</div><div className="font-mono text-[10px] uppercase text-chalk-dim">{ordinal(p.rank).replace(/\d+/, "")} of {p.field}</div></> : <span className="font-mono text-xs text-chalk-dim">{r.status === "WITHDRAWN" ? "WD" : "—"}</span>}
            </div>
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[.14em] text-chalk-dim">{dateRange(r.event.startsAt, r.event.endsAt)}</div>
              <div className="h-display text-2xl">{r.event.name}</div>
              <div className="text-sm text-chalk-dim">{r.division.name}{r.teamName ? ` · ${r.teamName}` : ""}</div>
            </div>
          </Link>
        )) : <Empty>No past competitions yet.</Empty>)}

        {tab === "invitations" && (invites.length ? invites.map((i) => (
          <div key={i.id} className="card flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[.14em] text-chalk-dim">{dateRange(i.toEvent.startsAt, i.toEvent.endsAt)} · qualified {ordinal(i.rank)}</div>
              <div className="h-display text-2xl">{i.toEvent.name}</div>
              <div className="text-sm text-chalk-dim">{i.toDivision.name}{i.status === "PENDING" ? ` · respond by ${fmtDateTime(i.expiresAt)}` : ""}</div>
            </div>
            <div className="flex items-center gap-2">
              <Chip tone={i.status === "ACCEPTED" ? "ok" : i.status === "PENDING" ? "warn" : "neutral"}>{i.status.toLowerCase()}</Chip>
              {i.status === "PENDING" && i.expiresAt > now && <Link href={`/invitations/${i.token}`} className="btn-primary btn-sm">Respond</Link>}
            </div>
          </div>
        )) : <Empty>No invitations yet. Finish high in a qualifier and they'll appear here.</Empty>)}
      </div>
    </Container>
  );
}
