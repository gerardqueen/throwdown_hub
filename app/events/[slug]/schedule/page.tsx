import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getEventBySlug } from "@/lib/queries";
import { db, schema } from "@/lib/db";
import { Empty } from "@/components/ui";
import { fmtDate, fmtTimeOfDay } from "@/lib/format";

export default async function Schedule({ params }: { params: Promise<{ slug: string }> }) {
  const e = await getEventBySlug((await params).slug);
  if (!e) notFound();
  const heats = await db.query.heats.findMany({
    where: eq(schema.heats.eventId, e.id),
    with: { workout: true, division: true, slots: { with: { registration: { with: { captain: true } } } } },
    orderBy: (h, { asc }) => [asc(h.startsAt)],
  });

  const items = [
    ...e.scheduleItems.map((s) => ({ key: s.id, at: s.startsAt, end: s.endsAt, title: s.title, note: s.note, heat: null as null | (typeof heats)[number] })),
    ...heats.map((h) => ({ key: h.id, at: h.startsAt, end: null, title: h.name, note: [h.workout?.name, h.division?.name].filter(Boolean).join(" · "), heat: h })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  if (e.kind === "ONLINE_QUALIFIER") {
    return (
      <div className="grid gap-3">
        {e.workouts.map((w) => (
          <div key={w.id} className="card flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="h-display text-2xl">{w.name}</div>
            <div className="text-sm text-chalk-dim">{w.releaseAt ? fmtDate(w.releaseAt, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "TBC"} → {w.deadlineAt ? fmtDate(w.deadlineAt, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "TBC"}</div>
          </div>
        ))}
      </div>
    );
  }
  if (!items.length) return <Empty>The schedule and heat lists are published closer to the event.</Empty>;

  let lastDay = "";
  return (
    <div className="max-w-3xl">
      {items.map((it) => {
        const day = fmtDate(it.at, { weekday: "long", day: "numeric", month: "long" });
        const header = day !== lastDay ? ((lastDay = day), <h3 key={day} className="h-display mb-3 mt-8 text-2xl first:mt-0">{day}</h3>) : null;
        return (
          <div key={it.key}>
            {header}
            <div className="grid grid-cols-[80px_1fr] gap-4 border-t border-ink-600 py-3">
              <div className="font-mono text-sm accent">{fmtTimeOfDay(it.at)}{it.end && <span className="block text-chalk-mute">{fmtTimeOfDay(it.end)}</span>}</div>
              <div>
                <div className="font-semibold">{it.title}</div>
                {it.note && <div className="text-xs text-chalk-dim">{it.note}</div>}
                {it.heat && it.heat.slots.length > 0 && (
                  <ol className="mt-2 grid gap-x-6 gap-y-0.5 text-xs sm:grid-cols-2">
                    {it.heat.slots.sort((a, b) => a.lane - b.lane).map((s) => (
                      <li key={s.id}><span className="font-mono text-chalk-mute">Lane {s.lane}</span> {s.registration.teamName || `${s.registration.captain.firstName} ${s.registration.captain.lastName}`}</li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </div>
        );
      })}
      <p className="mt-4 text-xs text-chalk-mute">Times are UK time and may change on the day.</p>
    </div>
  );
}
