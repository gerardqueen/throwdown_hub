import Link from "next/link";
import { Container, SectionTitle, Empty } from "@/components/ui";
import { EventCard } from "@/components/event-card";
import { listEvents, listSeries } from "@/lib/queries";
import { dateRange } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [upcoming, series] = await Promise.all([listEvents({ when: "upcoming" }), listSeries()]);
  const now = new Date();
  const live = upcoming.filter((e) => e.startsAt <= now && e.endsAt >= now);
  const real = upcoming.filter((e) => !e.isDemo);
  const next = real[0];

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-ink-600">
        <div className="absolute inset-x-0 top-0 h-2 stripe opacity-80" />
        <Container className="grid gap-10 py-16 md:grid-cols-[1.4fr_1fr] md:py-24">
          <div>
            <div className="eyebrow mb-4">GRAFT Events · Season 2026–27</div>
            <h1 className="h-display text-[17vw] leading-[.82] md:text-[9rem]">
              Enter.<br />Compete.<br /><span className="text-signal">Rank.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-chalk/80">
              Register for every GRAFT competition in one place — submit qualifier scores, follow live leaderboards, accept your finals invitation and manage your team.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/events" className="btn-primary">Find an event</Link>
              <Link href="/dashboard" className="btn-ghost">My competitions</Link>
            </div>
          </div>
          {next && (
            <Link href={`/events/${next.slug}`} className="card group relative self-end p-6" style={{ ["--accent" as string]: next.series?.accent ?? "#FF5A1F" }}>
              <div className="eyebrow">Next up</div>
              <div className="mt-1 font-mono text-xs uppercase tracking-[.16em] accent">{next.series?.name}</div>
              <div className="h-display mt-2 text-4xl group-hover:text-white">{next.name}</div>
              <div className="mt-3 text-sm text-chalk-dim">{dateRange(next.startsAt, next.endsAt)} · {next.kind === "ONLINE_QUALIFIER" ? "Online" : next.city}</div>
              <div className="mt-6 h-1 w-16 bg-accent transition-all group-hover:w-full" />
            </Link>
          )}
        </Container>
      </section>

      <Container>
        {live.length > 0 && (
          <>
            <SectionTitle right={<span className="chip border-ok/50 text-ok"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ok" /> Live</span>}>Happening now</SectionTitle>
            <div className="grid gap-3">{live.map((e) => <EventCard key={e.id} e={e} />)}</div>
          </>
        )}

        <SectionTitle>The competitions</SectionTitle>
        <div className="grid gap-px overflow-hidden border border-ink-600 bg-ink-600 sm:grid-cols-2 lg:grid-cols-3">
          {series.map((s) => (
            <Link key={s.id} href={`/series/${s.slug}`} className="group relative bg-ink-800 p-6 transition hover:bg-ink-700" style={{ ["--accent" as string]: s.accent }}>
              <span className="absolute left-0 top-0 h-full w-1 origin-top scale-y-0 bg-accent transition group-hover:scale-y-100" />
              <div className="h-display text-4xl">{s.name}</div>
              <div className="mt-2 text-sm text-chalk-dim">{s.tagline}</div>
              <div className="mt-6 font-mono text-[11px] uppercase tracking-[.16em] accent">View events →</div>
            </Link>
          ))}
        </div>

        <SectionTitle right={<Link href="/events" className="text-xs font-bold uppercase tracking-[.12em] text-chalk-dim hover:text-chalk">All events →</Link>}>Upcoming</SectionTitle>
        {real.length ? <div className="grid gap-3">{real.slice(0, 8).map((e) => <EventCard key={e.id} e={e} />)}</div> : <Empty>No upcoming events yet.</Empty>}

        <section className="mt-16 grid gap-6 border border-ink-600 p-8 md:grid-cols-3">
          {[
            ["Online qualifiers", "Workouts release weekly. Film it, submit your score and video, and track judging in your dashboard."],
            ["Live leaderboards", "Every workout ranked by division, updated as judges enter scores. Points by placing — lowest total wins."],
            ["Finals invitations", "Qualify and your invitation lands in your dashboard. Accept and pay within 7 days or it passes down the board."],
          ].map(([t, d]) => (
            <div key={t}>
              <div className="h-display text-2xl">{t}</div>
              <p className="mt-2 text-sm text-chalk-dim">{d}</p>
            </div>
          ))}
        </section>
      </Container>
    </>
  );
}
