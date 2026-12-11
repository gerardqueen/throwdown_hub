import { eq } from "drizzle-orm";
import { requireEventAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Flash } from "@/components/flash";
import { Field, SectionTitle, Empty } from "@/components/ui";
import { deleteHeats, generateHeats, saveScheduleItem } from "@/app/actions/admin";
import { fmtDateTime, toLocalInput } from "@/lib/format";

export default async function HeatsAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { event } = await requireEventAdmin(id);
  const [divs, ws, heats, items] = await Promise.all([
    db.query.divisions.findMany({ where: eq(schema.divisions.eventId, id), orderBy: (d, { asc }) => [asc(d.sort)] }),
    db.query.workouts.findMany({ where: eq(schema.workouts.eventId, id), orderBy: (w, { asc }) => [asc(w.sort)] }),
    db.query.heats.findMany({ where: eq(schema.heats.eventId, id), with: { slots: { with: { registration: { with: { captain: true } } } }, workout: true }, orderBy: (h, { asc }) => [asc(h.startsAt)] }),
    db.query.scheduleItems.findMany({ where: eq(schema.scheduleItems.eventId, id), orderBy: (s, { asc }) => [asc(s.startsAt)] }),
  ]);

  return (
    <div>
      <Flash msg={sp.msg} />
      {event.kind === "IN_PERSON" && (
        <>
          <form action={generateHeats} className="card grid gap-4 p-5 md:grid-cols-4">
            <input type="hidden" name="eventId" value={id} />
            <div className="md:col-span-4"><div className="eyebrow">Build heats</div><p className="mt-1 text-xs text-chalk-dim">Fills lanes for each selected division in turn. Ordered by current leaderboard puts the leaders in the last heat.</p></div>
            <Field label="Workout"><select name="workoutId" className="input"><option value="">—</option>{ws.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
            <Field label="First heat starts"><input name="startsAt" type="datetime-local" defaultValue={toLocalInput(event.startsAt)} required className="input" /></Field>
            <div className="grid grid-cols-2 gap-2"><Field label="Lanes"><input name="lanes" type="number" defaultValue={10} className="input" /></Field><Field label="Mins apart"><input name="gapMinutes" type="number" defaultValue={15} className="input" /></Field></div>
            <Field label="Order"><select name="order" className="input"><option value="rank">Leaderboard (leaders last)</option><option value="random">Random</option><option value="registration">Registration order</option></select></Field>
            <div className="md:col-span-4 grid gap-1 text-sm sm:grid-cols-3">
              {divs.map((d) => <label key={d.id} className="flex items-center gap-2"><input type="checkbox" name="divisionIds" value={d.id} /> {d.name}</label>)}
            </div>
            <div className="md:col-span-4"><button className="btn-primary btn-sm">Generate heats</button></div>
          </form>

          <SectionTitle right={heats.length ? <form action={deleteHeats}><input type="hidden" name="eventId" value={id} /><input type="hidden" name="all" value="1" /><button className="btn-danger btn-sm">Clear all heats</button></form> : null}>Heats ({heats.length})</SectionTitle>
          {heats.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {heats.map((h) => (
                <div key={h.id} className="card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div><div className="font-semibold">{h.name}</div><div className="text-xs text-chalk-dim">{fmtDateTime(h.startsAt)}{h.workout ? ` · ${h.workout.name}` : ""}</div></div>
                    <div className="flex items-center gap-3">
                      {h.workout?.scorecard && <a href={`/print/scorecards/${id}?w=${h.workoutId}&heat=${h.id}`} className="text-xs accent hover:underline">Scorecards</a>}
                      <form action={deleteHeats}><input type="hidden" name="eventId" value={id} /><input type="hidden" name="heatId" value={h.id} /><button className="text-xs text-chalk-mute hover:text-bad">Remove</button></form>
                    </div>
                  </div>
                  <ol className="mt-2 text-xs">{h.slots.sort((a, b) => a.lane - b.lane).map((s) => <li key={s.id}><span className="font-mono text-chalk-mute">L{s.lane}</span> {s.registration.teamName ?? `${s.registration.captain.firstName} ${s.registration.captain.lastName}`}</li>)}</ol>
                </div>
              ))}
            </div>
          ) : <Empty>No heats yet.</Empty>}
        </>
      )}

      <SectionTitle>Schedule</SectionTitle>
      <div className="space-y-2">
        {items.map((s) => (
          <form key={s.id} action={saveScheduleItem} className="card flex items-center justify-between gap-3 p-3 text-sm">
            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="id" value={s.id} />
            <span><span className="font-mono text-chalk-dim">{fmtDateTime(s.startsAt)}</span> — {s.title}{s.note ? ` · ${s.note}` : ""}</span>
            <button name="delete" value="1" className="text-xs text-chalk-mute hover:text-bad">Remove</button>
          </form>
        ))}
        <form action={saveScheduleItem} className="card grid gap-2 border-dashed p-3 md:grid-cols-5">
          <input type="hidden" name="eventId" value={id} />
          <input name="title" placeholder="e.g. Athlete briefing" className="input md:col-span-2" />
          <input name="startsAt" type="datetime-local" className="input" />
          <input name="note" placeholder="Note (optional)" className="input" />
          <button className="btn-ghost btn-sm">Add</button>
        </form>
      </div>
    </div>
  );
}
