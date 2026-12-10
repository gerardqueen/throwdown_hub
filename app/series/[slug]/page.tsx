import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Container, SectionTitle, Empty } from "@/components/ui";
import { EventCard } from "@/components/event-card";
import { listEvents } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function SeriesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await db.query.series.findFirst({ where: eq(schema.series.slug, slug) });
  if (!s) notFound();
  const [up, past] = await Promise.all([listEvents({ when: "upcoming", seriesId: s.id }), listEvents({ when: "past", seriesId: s.id })]);
  return (
    <div style={{ ["--accent" as string]: s.accent }}>
      <section className="border-b border-ink-600">
        <div className="h-2 stripe" />
        <Container className="py-16">
          <div className="eyebrow mb-3">Competition series</div>
          <h1 className="h-display text-6xl md:text-8xl">{s.name}</h1>
          <p className="mt-4 text-lg text-chalk-dim">{s.tagline}</p>
        </Container>
      </section>
      <Container>
        <SectionTitle>Upcoming</SectionTitle>
        {up.length ? <div className="grid gap-3">{up.map((e) => <EventCard key={e.id} e={e} />)}</div> : <Empty>Dates to be announced.</Empty>}
        {past.length > 0 && (<><SectionTitle>Results</SectionTitle><div className="grid gap-3">{past.map((e) => <EventCard key={e.id} e={e} />)}</div></>)}
      </Container>
    </div>
  );
}
