import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getEventBySlug } from "@/lib/queries";
import { divisionLeaderboard } from "@/lib/leaderboard";
import { LeaderboardTable } from "@/components/leaderboard-table";
import { Empty, Notice } from "@/components/ui";
import { currentUser, canAdminOrg } from "@/lib/auth";
import { db, schema } from "@/lib/db";

export default async function Leaderboard({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ d?: string }> }) {
  const e = await getEventBySlug((await params).slug);
  if (!e) notFound();
  const sp = await searchParams;
  const user = await currentUser();
  const admin = !!user && (await canAdminOrg(user, e.orgId));

  if (!e.leaderboardPublic && !admin) return <Empty>The leaderboard will be published once judging is complete.</Empty>;
  if (!e.divisions.length) return <Empty>No divisions yet.</Empty>;

  // Default to the user's own division if they're registered
  let mine: string[] = [];
  let myDiv: string | undefined;
  if (user) {
    const regs = await db.query.registrations.findMany({ where: and(eq(schema.registrations.eventId, e.id), eq(schema.registrations.captainId, user.id)) });
    mine = regs.map((r) => r.id);
    myDiv = regs[0]?.divisionId;
  }
  const div = e.divisions.find((d) => d.id === sp.d) ?? e.divisions.find((d) => d.id === myDiv) ?? e.divisions[0];
  const data = await divisionLeaderboard(e.id, div.id, { admin });
  const now = new Date();
  const live = e.startsAt <= now && e.endsAt >= now;

  return (
    <div>
      <div className="mb-5 flex gap-1.5 overflow-x-auto pb-2">
        {e.divisions.map((d) => (
          <Link key={d.id} href={`?d=${d.id}`} scroll={false} className={`chip shrink-0 py-1.5 ${d.id === div.id ? "border-accent text-chalk bg-[color:var(--accent)]/15" : "border-ink-500 text-chalk-dim hover:text-chalk"}`}>{d.name}</Link>
        ))}
      </div>
      {admin && !e.leaderboardPublic && <div className="mb-4"><Notice tone="warn">Hidden from the public — you're seeing the organiser view.</Notice></div>}
      {data.rows.length === 0 ? (
        <Empty>No confirmed entries in {div.name} yet.</Empty>
      ) : (
        <LeaderboardTable initial={JSON.parse(JSON.stringify(data))} pollUrl={`/api/leaderboard/${e.id}/${div.id}${admin ? "?view=organiser" : ""}`} live={live} highlight={mine} method={e.scoringMethod} />
      )}
    </div>
  );
}
