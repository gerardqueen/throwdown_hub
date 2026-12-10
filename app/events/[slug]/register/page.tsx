import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { getEventBySlug } from "@/lib/queries";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { register } from "@/app/actions/register";
import { RegisterForm } from "@/components/register-form";
import { Empty, Notice } from "@/components/ui";
import { regState } from "@/lib/reg-state";
import { stripeEnabled } from "@/lib/payments";

export const metadata = { title: "Register" };

export default async function RegisterPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; cancelled?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const user = await requireUser(`/events/${slug}/register`);
  const e = await getEventBySlug(slug);
  if (!e) notFound();
  const st = regState(e);
  if (!st.open) return <Empty>{st.label}. {e.entryMode === "INVITE_ONLY" && <Link href="/dashboard?tab=invitations" className="accent underline">Check your invitations</Link>}</Empty>;

  const confirmed = await db.query.registrations.findFirst({ where: and(eq(schema.registrations.eventId, e.id), eq(schema.registrations.captainId, user.id), eq(schema.registrations.status, "CONFIRMED")) });

  const counts = await db.select({ d: schema.registrations.divisionId, n: sql<number>`count(*)::int` }).from(schema.registrations)
    .where(and(eq(schema.registrations.eventId, e.id), eq(schema.registrations.status, "CONFIRMED"))).groupBy(schema.registrations.divisionId);
  const gyms = (await db.select({ name: schema.gyms.name }).from(schema.gyms).orderBy(schema.gyms.name).limit(2000)).map((g) => g.name);

  if (e.divisions.length === 0) redirect(`/events/${slug}`);

  return (
    <div>
      {sp.error && <div className="mb-6"><Notice tone="bad">{sp.error}</Notice></div>}
      {sp.cancelled && <div className="mb-6"><Notice tone="warn">Payment cancelled — your place isn't confirmed yet.</Notice></div>}
      {confirmed && <div className="mb-6"><Notice tone="ok">You're already registered for this event. <Link href={`/dashboard/registrations/${confirmed.id}`} className="underline">Manage your registration</Link> — or enter another division below.</Notice></div>}
      <RegisterForm
        slug={slug}
        action={register}
        demo={!stripeEnabled()}
        waiver={e.waiverText}
        gyms={gyms}
        divisions={e.divisions.map((d) => ({ id: d.id, name: d.name, teamSize: d.teamSize, pricePence: d.pricePence, instalmentCount: d.instalmentCount, instalmentPence: d.instalmentPence, gender: d.gender, competesOn: d.competesOn, soldOut: d.capacity != null && (counts.find((c) => c.d === d.id)?.n ?? 0) >= d.capacity }))}
        defaults={{
          gender: user.gender, dob: user.dob ? user.dob.toISOString().slice(0, 10) : "", phone: user.phone ?? "", emergencyName: user.emergencyName ?? "",
          emergencyPhone: user.emergencyPhone ?? "", nation: user.nation ?? "", instagram: user.instagram ?? "", gym: user.gym?.name ?? "",
        }}
      />
    </div>
  );
}
