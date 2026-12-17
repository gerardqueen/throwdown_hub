"use server";
import { redirect } from "next/navigation";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { startRegistrationCheckout } from "@/lib/payments";
import { sendEmail, link, esc } from "@/lib/email";
import { ageOn } from "@/lib/format";
import { regState, findOrCreateGym, validateCode, applyDiscount } from "@/lib/registration";

function fail(slug: string, msg: string): never {
  redirect(`/events/${slug}/register?error=${encodeURIComponent(msg)}`);
}

export async function register(fd: FormData) {
  const slug = String(fd.get("slug"));
  const user = await requireUser(`/events/${slug}/register`);
  const event = await db.query.events.findFirst({ where: eq(schema.events.slug, slug), with: { divisions: true } });
  if (!event) redirect("/events");
  if (!regState(event).open) fail(slug, "Registration isn't open for this event.");

  const division = event.divisions.find((d) => d.id === fd.get("divisionId"));
  if (!division) fail(slug, "Choose a division.");

  // Capacity
  if (division.capacity != null) {
    const taken = await db.$count(schema.registrations, and(eq(schema.registrations.divisionId, division.id), eq(schema.registrations.status, "CONFIRMED")));
    if (taken >= division.capacity) fail(slug, `${division.name} is sold out.`);
  }

  // Athlete profile (saved back to their account)
  const dobStr = String(fd.get("dob") ?? "");
  const dob = dobStr ? new Date(dobStr + "T12:00:00Z") : user.dob;
  const gender = (fd.get("gender") as "MALE" | "FEMALE" | null) || user.gender;
  const gymId = fd.get("noGym") ? null : await findOrCreateGym(String(fd.get("gym") ?? ""));
  const profile = {
    phone: String(fd.get("phone") ?? "").trim() || user.phone,
    emergencyName: String(fd.get("emergencyName") ?? "").trim() || user.emergencyName,
    emergencyPhone: String(fd.get("emergencyPhone") ?? "").trim() || user.emergencyPhone,
    nation: String(fd.get("nation") ?? "").trim() || user.nation,
    instagram: String(fd.get("instagram") ?? "").trim().replace(/^@/, "") || user.instagram,
    dob, gender, gymId,
  };
  if (!profile.phone || !profile.emergencyName || !profile.emergencyPhone) fail(slug, "Phone number and emergency contact are required.");
  if (!dob) fail(slug, "Date of birth is required.");
  await db.update(schema.users).set(profile).where(eq(schema.users.id, user.id));

  // Eligibility (captain) — individuals must match gender; age limits checked on competition day
  const age = ageOn(dob, event.startsAt);
  if (division.teamSize === 1 && (division.gender === "MALE" || division.gender === "FEMALE") && gender && gender !== division.gender) fail(slug, `${division.name} is a ${division.gender.toLowerCase()} division.`);
  if (division.minAge != null && division.teamSize === 1 && age != null && age < division.minAge) fail(slug, `You need to be ${division.minAge}+ on competition day for ${division.name}.`);
  if (division.maxAge != null && age != null && age > division.maxAge) fail(slug, `${division.name} is for athletes up to age ${division.maxAge}.`);

  if (!fd.get("waiver")) fail(slug, "Please accept the waiver.");

  // Team
  const teamName = String(fd.get("teamName") ?? "").trim();
  const mates: { name: string; email: string }[] = [];
  if (division.teamSize > 1) {
    if (!teamName) fail(slug, "Give your team a name.");
    for (let i = 1; i < division.teamSize; i++) {
      const name = String(fd.get(`mate${i}Name`) ?? "").trim();
      const email = String(fd.get(`mate${i}Email`) ?? "").trim().toLowerCase();
      if (!name || !/^\S+@\S+\.\S+$/.test(email)) fail(slug, `Add a name and email for teammate ${i + 1}.`);
      if (email === user.email) fail(slug, "Teammates need their own email addresses.");
      mates.push({ name, email });
    }
  }

  // Price
  const v = await validateCode(event.orgId, event.id, String(fd.get("code") ?? ""));
  if ("error" in v) fail(slug, v.error!);
  const plan = fd.get("plan") === "INSTALMENTS" && division.instalmentCount && division.instalmentPence ? "INSTALMENTS" : "FULL";
  const fullPrice = plan === "INSTALMENTS" ? division.instalmentCount! * division.instalmentPence! : division.pricePence;
  const due = applyDiscount(fullPrice, v.code ?? null);
  const finalPlan = due < fullPrice ? "FULL" : plan; // discounted entries pay in one go

  // Re-use an unpaid registration for the same event instead of piling up duplicates
  const existing = await db.query.registrations.findFirst({
    where: and(eq(schema.registrations.eventId, event.id), eq(schema.registrations.captainId, user.id), inArray(schema.registrations.status, ["PENDING_PAYMENT", "CONFIRMED"]), eq(schema.registrations.divisionId, division.id)),
  });
  if (existing?.status === "CONFIRMED") redirect(`/dashboard/registrations/${existing.id}`);
  if (existing) await db.delete(schema.registrations).where(eq(schema.registrations.id, existing.id));

  const [reg] = await db.insert(schema.registrations).values({
    eventId: event.id, divisionId: division.id, captainId: user.id, teamName: teamName || null, gymId,
    plan: finalPlan, amountDuePence: due, discountCodeId: v.code?.id ?? null, waiverAcceptedAt: new Date(),
    tshirtSize: String(fd.get("tshirt") ?? "") || null,
  }).returning();

  await db.insert(schema.teamMembers).values([
    { registrationId: reg.id, userId: user.id, email: user.email, name: `${user.firstName} ${user.lastName}`, slot: 0, accepted: true },
    ...mates.map((m, i) => ({ registrationId: reg.id, email: m.email, name: m.name, slot: i + 1 })),
  ]);

  // Link teammates who already have accounts, and email everyone their invite
  const members = await db.query.teamMembers.findMany({ where: eq(schema.teamMembers.registrationId, reg.id) });
  for (const m of members.filter((x) => x.slot > 0)) {
    const u = await db.query.users.findFirst({ where: eq(schema.users.email, m.email) });
    if (u) await db.update(schema.teamMembers).set({ userId: u.id }).where(eq(schema.teamMembers.id, m.id));
    await sendEmail(m.email, `${user.firstName} added you to ${teamName} — ${event.name}`,
      `<p>Hi ${esc(m.name.split(" ")[0])},</p><p>${esc(user.firstName)} ${esc(user.lastName)} has entered you in <b>${division.name}</b> at <b>${event.name}</b> as part of <b>${esc(teamName)}</b>.</p><p>Confirm your spot and fill in your athlete details:</p><p>${link(`/team-invite/${m.inviteToken}`, "Join the team")}</p>`);
  }

  const url = await startRegistrationCheckout(reg.id);
  redirect(url);
}

export async function resumePayment(fd: FormData) {
  const id = String(fd.get("registrationId"));
  const user = await requireUser();
  const reg = await db.query.registrations.findFirst({ where: eq(schema.registrations.id, id) });
  if (!reg || reg.captainId !== user.id || reg.status !== "PENDING_PAYMENT") redirect("/dashboard");
  redirect(await startRegistrationCheckout(reg.id));
}
