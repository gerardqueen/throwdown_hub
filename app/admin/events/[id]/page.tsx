import { eq } from "drizzle-orm";
import { requireEventAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { EventFormFields } from "@/components/event-form";
import { Flash } from "@/components/flash";
import { SectionTitle } from "@/components/ui";
import { deleteEvent, saveFaq, setEventStatus, updateEvent } from "@/app/actions/admin";

export default async function EventDetailsAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { event } = await requireEventAdmin(id);
  const series = await db.query.series.findMany({ where: eq(schema.series.orgId, event.orgId) });
  const faqs = await db.query.faqs.findMany({ where: eq(schema.faqs.eventId, id), orderBy: (f, { asc }) => [asc(f.sort)] });

  return (
    <div className="max-w-4xl">
      <Flash msg={sp.msg} />
      <div className="card mb-8 flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="text-sm">
          {event.status === "DRAFT" && <>This event is a <b>draft</b> — only organisers can see it.</>}
          {event.status === "PUBLISHED" && <>Live on the site{event.entryMode === "OPEN" ? " and taking registrations within its window" : ""}.</>}
          {event.status === "COMPLETED" && <>Completed — results stay public.</>}
        </div>
        <form action={setEventStatus} className="flex gap-2">
          <input type="hidden" name="eventId" value={id} />
          {event.status !== "PUBLISHED" && <button name="status" value="PUBLISHED" className="btn-primary btn-sm">Publish</button>}
          {event.status !== "DRAFT" && <button name="status" value="DRAFT" className="btn-ghost btn-sm">Unpublish</button>}
          {event.status === "PUBLISHED" && <button name="status" value="COMPLETED" className="btn-ghost btn-sm">Mark completed</button>}
        </form>
      </div>

      <form action={updateEvent} className="space-y-6">
        <input type="hidden" name="eventId" value={id} />
        <EventFormFields e={event} series={series} />
        <div className="flex flex-wrap gap-6 border-t border-ink-600 pt-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="leaderboardPublic" defaultChecked={event.leaderboardPublic} /> Leaderboard visible to the public</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="scoresLocked" defaultChecked={event.scoresLocked} /> Lock athlete score submissions</label>
        </div>
        <button className="btn-primary">Save details</button>
      </form>

      <div id="faqs" />
      <SectionTitle>FAQs</SectionTitle>
      <div className="space-y-3">
        {faqs.map((f) => (
          <form key={f.id} action={saveFaq} className="card grid gap-2 p-3">
            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="id" value={f.id} />
            <input name="question" defaultValue={f.question} className="input font-semibold" />
            <textarea name="answer" defaultValue={f.answer} rows={2} className="input" />
            <div className="flex gap-2"><button className="btn-ghost btn-sm">Save</button><button name="delete" value="1" className="btn-danger btn-sm">Delete</button></div>
          </form>
        ))}
        <form action={saveFaq} className="card grid gap-2 border-dashed p-3">
          <input type="hidden" name="eventId" value={id} />
          <input name="question" placeholder="New question" className="input" />
          <textarea name="answer" placeholder="Answer" rows={2} className="input" />
          <div><button className="btn-ghost btn-sm">Add FAQ</button></div>
        </form>
      </div>

      <details className="mt-16 border border-bad/30 p-4">
        <summary className="cursor-pointer text-xs font-bold uppercase tracking-[.12em] text-bad">Delete event</summary>
        <form action={deleteEvent} className="mt-3 flex flex-wrap gap-2">
          <input type="hidden" name="eventId" value={id} />
          <input name="confirm" placeholder={`Type ${event.slug}`} className="input max-w-sm" />
          <button className="btn-danger btn-sm">Delete permanently</button>
        </form>
      </details>
    </div>
  );
}
