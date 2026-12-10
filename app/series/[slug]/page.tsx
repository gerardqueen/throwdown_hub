import { notFound } from "next/navigation";
import Image from "next/image";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Container, SectionTitle, Empty } from "@/components/ui";
import { EventCard, EventGrid } from "@/components/event-card";
import { listEvents } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function SeriesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await db.query.series.findFirst({ where: eq(schema.series.slug, slug) });
  if (!s) notFound();
  const [up, past] = await Promise.all([listEvents({ when: "upcoming", seriesId: s.id }), listEvents({ when: "past", seriesId: s.id })]);
  return (
    <div style={{ ["--accent" as string]: s.accent }}>
      <section className="relative overflow-hidden border-b border-ink-600">
        {s.imageUrl && <Image src={s.imageUrl} alt="" fill priority sizes="100vw" className="scale-110 object-cover opacity-35 blur-[3px]" />}
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/80 to-ink/20" />
        <div className="relative h-1.5 stripe" />
        <Container className="relative flex items-center gap-6 py-16 md:py-24">
          {s.logoUrl && <div className="relative hidden h-32 w-32 shrink-0 overflow-hidden border border-ink-500 shadow-2xl sm:block"><Image src={s.logoUrl} alt="" fill sizes="128px" className="object-cover" /></div>}
          <div>
            <div className="eyebrow mb-3 text-chalk/70">Competition series</div>
            <h1 className="h-display text-6xl md:text-8xl">{s.name}</h1>
            <p className="mt-4 text-lg text-chalk/80">{s.tagline}</p>
          </div>
        </Container>
      </section>
      <Container>
        <SectionTitle>Upcoming</SectionTitle>
        {up.length ? <EventGrid>{up.map((e) => <EventCard key={e.id} e={e} />)}</EventGrid> : <Empty>Dates to be announced.</Empty>}
        {past.length > 0 && (<><SectionTitle>Results</SectionTitle><EventGrid>{past.map((e) => <EventCard key={e.id} e={e} />)}</EventGrid></>)}
      </Container>
    </div>
  );
}
