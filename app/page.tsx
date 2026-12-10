import Link from "next/link";
import Image from "next/image";
import { Container, SectionTitle, Empty } from "@/components/ui";
import { EventCard, EventGrid, eventImage } from "@/components/event-card";
import { listEvents, listSeries } from "@/lib/queries";
import { dateRange } from "@/lib/format";
import { GRAFT_VENUE_PHOTO } from "@/db/brand";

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
        <Image src={GRAFT_VENUE_PHOTO} alt="" fill priority sizes="100vw" className="object-cover opacity-40 grayscale" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/85 to-ink/30" />
        <div className="absolute inset-x-0 top-0 h-1.5 stripe opacity-90" />
        <Container className="relative grid gap-10 py-16 md:grid-cols-[1.3fr_1fr] md:py-24">
          <div>
            <div className="eyebrow mb-4 text-chalk/70">GRAFT Events · Season 2026–27</div>
            <h1 className="h-display text-[17vw] leading-[.82] md:text-[8.5rem]">
              Ready<br />to <span className="text-signal">GRAFT?</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-chalk/85">
              Every GRAFT competition in one place. Enter, submit qualifier scores, follow live leaderboards and accept your finals invitation.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/events" className="btn-primary">Find an event</Link>
              <Link href="/dashboard" className="btn-ghost bg-ink/40 backdrop-blur">My competitions</Link>
            </div>
          </div>
          {next && (
            <Link href={`/events/${next.slug}`} className="group relative self-end overflow-hidden border border-ink-500 bg-ink-800/90 backdrop-blur" style={{ ["--accent" as string]: next.series?.accent ?? "#2F91F5" }}>
              <div className="relative aspect-[1080/495]">
                <Image src={eventImage(next)} alt={next.name} fill sizes="480px" className="object-cover transition duration-500 group-hover:scale-[1.03]" />
              </div>
              <div className="p-5">
                <div className="eyebrow">Next up</div>
                <div className="h-display mt-1 text-3xl group-hover:text-white">{next.name}</div>
                <div className="mt-2 text-sm text-chalk-dim">{dateRange(next.startsAt, next.endsAt)} · {next.kind === "ONLINE_QUALIFIER" ? "Online" : next.city}</div>
              </div>
              <span className="absolute inset-x-0 bottom-0 h-1 bg-accent" />
            </Link>
          )}
        </Container>
      </section>

      <Container>
        {live.length > 0 && (
          <>
            <SectionTitle right={<span className="chip border-ok/50 text-ok"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ok" /> Live</span>}>Happening now</SectionTitle>
            <EventGrid>{live.map((e) => <EventCard key={e.id} e={e} />)}</EventGrid>
          </>
        )}

        <SectionTitle>The competitions</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {series.map((s, i) => (
            <Link key={s.id} href={`/series/${s.slug}`} className="group relative flex flex-col overflow-hidden border border-ink-600 bg-ink-800 transition hover:-translate-y-0.5 hover:border-[color:var(--accent)]" style={{ ["--accent" as string]: s.accent }}>
              <div className="relative aspect-[1080/495] overflow-hidden bg-ink-700">
                {s.imageUrl && <Image src={s.imageUrl} alt={s.name} fill priority={i < 3} sizes="(min-width:1024px) 400px, 50vw" className="object-cover transition duration-500 group-hover:scale-[1.05]" />}
              </div>
              <div className="flex items-end justify-between gap-3 p-4">
                <div>
                  <div className="h-display text-2xl">{s.name}</div>
                  <div className="mt-0.5 text-xs text-chalk-dim">{s.tagline}</div>
                </div>
                <span className="shrink-0 font-mono text-[11px] uppercase tracking-[.14em] accent">Events →</span>
              </div>
              <span className="absolute inset-x-0 bottom-0 h-1 origin-left scale-x-0 bg-accent transition duration-300 group-hover:scale-x-100" />
            </Link>
          ))}
        </div>

        <SectionTitle right={<Link href="/events" className="text-xs font-bold uppercase tracking-[.12em] text-chalk-dim hover:text-chalk">All events →</Link>}>Upcoming</SectionTitle>
        {real.length ? <EventGrid>{real.slice(0, 9).map((e, i) => <EventCard key={e.id} e={e} priority={i < 3} />)}</EventGrid> : <Empty>No upcoming events yet.</Empty>}

        <section className="mt-16 grid gap-px overflow-hidden border border-ink-600 bg-ink-600 md:grid-cols-3">
          {[
            ["Online qualifiers", "Workouts release weekly. Film it, submit your score and video, and track judging in your dashboard."],
            ["Live leaderboards", "Every workout ranked by division, updated as judges enter scores. Points by placing — lowest total wins."],
            ["Finals invitations", "Qualify and your invitation lands in your dashboard. Accept and pay within 7 days or it passes down the board."],
          ].map(([t, d]) => (
            <div key={t} className="bg-ink-800 p-6">
              <div className="mb-3 h-1 w-10 bg-signal" />
              <div className="h-display text-2xl">{t}</div>
              <p className="mt-2 text-sm text-chalk-dim">{d}</p>
            </div>
          ))}
        </section>
      </Container>
    </>
  );
}
