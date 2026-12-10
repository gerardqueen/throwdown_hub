import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Container, Empty, PageTitle, Tabs, Chip } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { formatTime } from "@/lib/scoring";

export const dynamic = "force-dynamic";
export const metadata = { title: "Judging" };

async function judgeableEventIds(user: Awaited<ReturnType<typeof requireUser>>) {
  const orgIds = user.role === "SUPERADMIN" ? (await db.query.organisations.findMany({ columns: { id: true } })).map((o) => o.id) : user.memberships.map((m) => m.orgId);
  if (!orgIds.length) return [];
  return (await db.query.events.findMany({ where: inArray(schema.events.orgId, orgIds), columns: { id: true } })).map((e) => e.id);
}

export default async function JudgeQueue({ searchParams }: { searchParams: Promise<{ tab?: string; event?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/judge");
  const eventIds = await judgeableEventIds(user);
  if (!eventIds.length) return <Container><PageTitle title="Judging" /><Empty>You're not a judge for any organisation yet. Ask an organiser to add you.</Empty></Container>;

  const tab = sp.tab === "appeals" ? "appeals" : "queue";
  const regIds = (await db.query.registrations.findMany({ where: and(inArray(schema.registrations.eventId, sp.event ? [sp.event] : eventIds), eq(schema.registrations.status, "CONFIRMED")), columns: { id: true } })).map((r) => r.id);
  const scores = regIds.length ? await db.query.scores.findMany({
    where: and(inArray(schema.scores.registrationId, regIds), tab === "appeals" ? eq(schema.scores.appealStatus, "OPEN") : eq(schema.scores.status, "SUBMITTED")),
    with: { workout: true, registration: { with: { event: true, division: true, captain: true, members: true } } },
    orderBy: (s, { asc }) => [asc(s.submittedAt)],
    limit: 300,
  }) : [];
  // Only judge online workouts after their deadline (or in-person events any time)
  const now = new Date();
  const ready = scores.filter((s) => tab === "appeals" || s.registration.event.kind === "IN_PERSON" || !s.workout.deadlineAt || s.workout.deadlineAt < now || s.late);
  const waiting = scores.length - ready.length;
  const events = await db.query.events.findMany({ where: inArray(schema.events.id, eventIds), orderBy: (e, { desc }) => [desc(e.startsAt)], columns: { id: true, name: true } });

  return (
    <Container>
      <PageTitle eyebrow="Judges" title="Judging">
        <form className="flex gap-2"><input type="hidden" name="tab" value={tab} />
          <select name="event" defaultValue={sp.event ?? ""} className="input"><option value="">All events</option>{events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
          <button className="btn-ghost btn-sm">Filter</button>
        </form>
      </PageTitle>
      <Tabs active={tab} items={[{ key: "queue", href: `/judge${sp.event ? `?event=${sp.event}` : ""}`, label: "Video queue" }, { key: "appeals", href: `/judge?tab=appeals${sp.event ? `&event=${sp.event}` : ""}`, label: "Appeals" }]} />
      {waiting > 0 && <p className="mt-3 text-xs text-chalk-dim">{waiting} more submission{waiting > 1 ? "s" : ""} will join the queue when their workout deadline passes.</p>}
      <div className="mt-4">
        {ready.length ? (
          <table className="table-th">
            <thead><tr><th>Submitted</th><th>Athlete</th><th>Event · workout</th><th>Score</th><th /></tr></thead>
            <tbody>{ready.map((s, i) => {
              const r = s.registration;
              const who = r.members.find((m) => m.slot === s.memberSlot)?.name ?? `${r.captain.firstName} ${r.captain.lastName}`;
              const disp = s.capped ? `CAP +${s.repsShort}` : s.timeSecs != null ? formatTime(s.timeSecs) : s.value;
              return (
                <tr key={s.id}>
                  <td className="text-xs text-chalk-dim">{fmtDateTime(s.submittedAt)} {s.late && <Chip tone="warn">Late</Chip>}</td>
                  <td><div className="font-semibold">{who}</div><div className="text-xs text-chalk-dim">{r.teamName ? `${r.teamName} · ` : ""}{r.division.name}</div></td>
                  <td><div>{r.event.name}</div><div className="text-xs text-chalk-dim">{s.workout.name}</div></td>
                  <td className="font-mono">{disp}</td>
                  <td className="text-right"><Link href={`/judge/${s.id}?next=${encodeURIComponent(ready[i + 1] ? `/judge/${ready[i + 1].id}` : "/judge")}`} className="btn-primary btn-sm">{tab === "appeals" ? "Review appeal" : "Review"}</Link></td>
                </tr>
              );
            })}</tbody>
          </table>
        ) : <Empty>{tab === "appeals" ? "No open appeals." : "Queue is clear. 🎉"}</Empty>}
      </div>
    </Container>
  );
}
