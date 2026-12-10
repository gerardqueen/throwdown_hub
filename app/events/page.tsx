import Link from "next/link";
import { Container, PageTitle, Empty } from "@/components/ui";
import { EventCard } from "@/components/event-card";
import { listEvents, listSeries } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Events" };

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ view?: string; series?: string; q?: string }> }) {
  const sp = await searchParams;
  const view = sp.view === "results" ? "past" : "upcoming";
  const allSeries = await listSeries();
  const ser = allSeries.find((s) => s.slug === sp.series);
  let events = await listEvents({ when: view, seriesId: ser?.id });
  const q = sp.q?.trim().toLowerCase();
  if (q) events = events.filter((e) => [e.name, e.city, e.venue, e.series?.name].join(" ").toLowerCase().includes(q));

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const next = { view: sp.view, series: sp.series, q: sp.q, ...patch };
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    return `/events?${p.toString()}`;
  };

  return (
    <Container>
      <PageTitle eyebrow={view === "past" ? "Results" : "Calendar"} title={view === "past" ? "Results" : "Events"} />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Link href={qs({ view: undefined })} className={`btn-sm ${view === "upcoming" ? "btn-primary" : "btn-ghost"}`}>Upcoming</Link>
        <Link href={qs({ view: "results" })} className={`btn-sm ${view === "past" ? "btn-primary" : "btn-ghost"}`}>Results</Link>
        <span className="mx-2 h-6 w-px bg-ink-500" />
        <Link href={qs({ series: undefined })} className={`chip ${!ser ? "border-chalk text-chalk" : "border-ink-500 text-chalk-dim"}`}>All</Link>
        {allSeries.map((s) => (
          <Link key={s.id} href={qs({ series: s.slug })} className="chip" style={{ borderColor: ser?.id === s.id ? s.accent : undefined, color: ser?.id === s.id ? s.accent : undefined }}>{s.name}</Link>
        ))}
        <form className="ml-auto" action="/events">
          {sp.view && <input type="hidden" name="view" value={sp.view} />}
          {sp.series && <input type="hidden" name="series" value={sp.series} />}
          <input name="q" defaultValue={sp.q} placeholder="Search events or towns" className="input w-56" />
        </form>
      </div>
      {events.length ? <div className="grid gap-3">{events.map((e) => <EventCard key={e.id} e={e} />)}</div> : <Empty>No events match.</Empty>}
    </Container>
  );
}
