import { eq } from "drizzle-orm";
import { adminOrgs, requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Container, Field, PageTitle } from "@/components/ui";
import { EventFormFields } from "@/components/event-form";
import { Flash } from "@/components/flash";
import { createEvent } from "@/app/actions/admin";
import { redirect } from "next/navigation";

export default async function NewEvent({ searchParams }: { searchParams: Promise<{ org?: string; msg?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/admin");
  const orgs = await adminOrgs(user);
  const org = orgs.find((o) => o.id === sp.org) ?? orgs[0];
  if (!org) redirect("/admin");
  const series = await db.query.series.findMany({ where: eq(schema.series.orgId, org.id) });
  const events = await db.query.events.findMany({ where: eq(schema.events.orgId, org.id), orderBy: (e, { desc }) => [desc(e.startsAt)], columns: { id: true, name: true } });
  return (
    <Container className="max-w-4xl">
      <PageTitle eyebrow={org.name} title="New event" />
      <Flash msg={sp.msg} />
      <form action={createEvent} className="space-y-6">
        <input type="hidden" name="orgId" value={org.id} />
        <Field label="Copy divisions, workouts & FAQs from" hint="Fastest way to set up next year's edition or another GRAFT Hybrid date">
          <select name="copyFrom" className="input"><option value="">Start blank</option>{events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
        </Field>
        <EventFormFields series={series} />
        <button className="btn-primary">Create draft</button>
      </form>
    </Container>
  );
}
