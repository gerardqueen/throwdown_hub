"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { newId } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { findOrCreateGym } from "@/lib/registration";
import { parseTime } from "@/lib/scoring";
import { workoutAppliesTo, workoutIsReleased } from "@/lib/leaderboard";
import { hasLateUnlock, startLateFeeCheckout } from "@/lib/payments";
import { sendEmail, link, esc } from "@/lib/email";
import { declineInvitation } from "@/lib/invitations";
import { startRegistrationCheckout } from "@/lib/payments";

const back = (id: string, q = "") => `/dashboard/registrations/${id}${q}`;
function err(id: string, m: string): never {
  redirect(back(id, `?error=${encodeURIComponent(m)}`));
}

async function loadReg(id: string) {
  const user = await requireUser();
  const reg = await db.query.registrations.findFirst({ where: eq(schema.registrations.id, id), with: { event: true, division: true, members: true } });
  if (!reg) redirect("/dashboard");
  const slot = reg.members.find((m) => m.userId === user.id)?.slot;
  const isCaptain = reg.captainId === user.id;
  if (!isCaptain && slot == null) redirect("/dashboard");
  return { user, reg, isCaptain, mySlot: isCaptain ? 0 : slot! };
}

export async function updateProfile(fd: FormData) {
  const user = await requireUser();
  const num = (k: string) => { const v = Number(fd.get(k)); return Number.isFinite(v) && v > 0 ? Math.round(v) : null; };
  const dob = String(fd.get("dob") ?? "");
  await db.update(schema.users).set({
    firstName: String(fd.get("firstName") ?? user.firstName).trim() || user.firstName,
    lastName: String(fd.get("lastName") ?? user.lastName).trim() || user.lastName,
    gender: (fd.get("gender") as "MALE" | "FEMALE") || null,
    dob: dob ? new Date(dob + "T12:00:00Z") : null,
    phone: String(fd.get("phone") ?? "").trim() || null,
    nation: String(fd.get("nation") ?? "").trim() || null,
    instagram: String(fd.get("instagram") ?? "").trim().replace(/^@/, "") || null,
    heightCm: num("heightCm"), weightKg: num("weightKg"),
    emergencyName: String(fd.get("emergencyName") ?? "").trim() || null,
    emergencyPhone: String(fd.get("emergencyPhone") ?? "").trim() || null,
    gymId: await findOrCreateGym(String(fd.get("gym") ?? "")),
  }).where(eq(schema.users.id, user.id));
  redirect("/dashboard?saved=1");
}

export async function submitScore(fd: FormData) {
  const regId = String(fd.get("registrationId"));
  const { user, reg, isCaptain, mySlot } = await loadReg(regId);
  if (reg.status !== "CONFIRMED") err(regId, "Your registration isn't confirmed yet.");
  const workout = await db.query.workouts.findFirst({ where: eq(schema.workouts.id, String(fd.get("workoutId"))) });
  if (!workout || workout.eventId !== reg.eventId || !workoutAppliesTo(workout, reg.divisionId)) err(regId, "Workout not found.");
  if (!workoutIsReleased(workout)) err(regId, "This workout hasn't been released yet.");
  if (reg.event.scoresLocked) err(regId, "Scores for this event are locked.");

  const slot = Number(fd.get("slot") ?? 0);
  if (!isCaptain && slot !== mySlot) err(regId, "You can only submit your own score.");
  if (slot < 0 || slot >= reg.division.teamSize) err(regId, "Invalid team member.");

  const now = new Date();
  const past = !!workout.deadlineAt && workout.deadlineAt < now;
  const unlocked = past && (await hasLateUnlock(reg.id, workout.id));
  if (past && !unlocked) err(regId, `The deadline has passed. Contact the organiser — late submissions carry a £${(reg.event.lateFeePence / 100).toFixed(0)} admin fee.`);

  const existing = await db.query.scores.findFirst({ where: and(eq(schema.scores.registrationId, reg.id), eq(schema.scores.workoutId, workout.id), eq(schema.scores.memberSlot, slot)) });
  if (existing && existing.status !== "SUBMITTED") err(regId, "This score has already been judged and can't be changed. You can appeal a penalty instead.");

  const videoUrl = String(fd.get("videoUrl") ?? "").trim();
  if (workout.requiresVideo && !/^https?:\/\/\S+\.\S+/.test(videoUrl)) err(regId, "A working video link (YouTube, Vimeo, Google Drive…) is required.");

  const tb = String(fd.get("tiebreak") ?? "").trim();
  const tiebreakSecs = tb ? parseTime(tb) : null;
  if (tb && tiebreakSecs == null) err(regId, "Tiebreak time should look like 6:46.");

  const values: Partial<typeof schema.scores.$inferInsert> = { timeSecs: null, capped: false, repsShort: null, value: null, tiebreakSecs };
  if (workout.scoreType === "TIME" || workout.scoreType === "TIME_CAP_REPS") {
    if (workout.scoreType === "TIME_CAP_REPS" && fd.get("capped")) {
      const short = Number(fd.get("repsShort"));
      if (!Number.isInteger(short) || short < 0) err(regId, "Enter how many reps short of finishing you were.");
      values.capped = true; values.repsShort = short;
    } else {
      const t = parseTime(String(fd.get("time") ?? ""));
      if (t == null || t <= 0) err(regId, "Enter your time as mm:ss (e.g. 12:03).");
      if (workout.timeCapSecs && t! > workout.timeCapSecs) err(regId, "That time is over the time cap — tick 'Time capped' and enter reps short instead.");
      values.timeSecs = t;
    }
  } else {
    const v = Number(fd.get("value"));
    if (!Number.isFinite(v) || v < 0) err(regId, "Enter a number.");
    values.value = v;
  }

  const athleteId = reg.members.find((m) => m.slot === slot)?.userId ?? (slot === 0 ? reg.captainId : null);
  const row = { ...values, videoUrl: videoUrl || null, note: String(fd.get("note") ?? "").trim() || null, late: past, status: "SUBMITTED" as const, submittedAt: now, athleteId };
  if (existing) await db.update(schema.scores).set(row).where(eq(schema.scores.id, existing.id));
  else await db.insert(schema.scores).values({ ...row, registrationId: reg.id, workoutId: workout.id, memberSlot: slot });
  void user;
  revalidatePath(back(reg.id));
  redirect(back(reg.id, "?submitted=1"));
}

export async function payLateFee(fd: FormData) {
  const regId = String(fd.get("registrationId"));
  const { reg, isCaptain } = await loadReg(regId);
  if (!isCaptain) err(regId, "Only the team captain can pay fees.");
  redirect(await startLateFeeCheckout(reg.id, String(fd.get("workoutId"))));
}

export async function appealScore(fd: FormData) {
  const regId = String(fd.get("registrationId"));
  const { reg } = await loadReg(regId);
  const score = await db.query.scores.findFirst({ where: eq(schema.scores.id, String(fd.get("scoreId"))) });
  if (!score || score.registrationId !== reg.id) err(regId, "Score not found.");
  if (!(score.status === "PENALISED" || score.status === "REJECTED") || score.appealStatus !== "NONE") err(regId, "This score can't be appealed.");
  const closes = new Date((score.reviewedAt ?? new Date()).getTime() + reg.event.appealWindowHours * 3600_000);
  if (closes < new Date()) err(regId, `The ${reg.event.appealWindowHours}-hour appeal window has closed.`);
  const note = String(fd.get("appealNote") ?? "").trim();
  if (note.length < 10) err(regId, "Explain your appeal (a sentence or two, with timestamps if you can).");
  await db.update(schema.scores).set({ appealStatus: "OPEN", appealNote: note }).where(eq(schema.scores.id, score.id));
  redirect(back(reg.id, "?appealed=1"));
}

export async function updateTeammate(fd: FormData) {
  const regId = String(fd.get("registrationId"));
  const { reg, isCaptain, user } = await loadReg(regId);
  if (!isCaptain) err(regId, "Only the captain can change the team.");
  if (reg.event.editLockAt && reg.event.editLockAt < new Date()) err(regId, "The registration edit deadline has passed.");
  const slot = Number(fd.get("slot"));
  const name = String(fd.get("name") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (slot < 1 || !name || !/^\S+@\S+\.\S+$/.test(email)) err(regId, "Enter a name and valid email.");
  const existingUser = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  const token = newId();
  await db.update(schema.teamMembers).set({ name, email, userId: existingUser?.id ?? null, accepted: false, inviteToken: token })
    .where(and(eq(schema.teamMembers.registrationId, reg.id), eq(schema.teamMembers.slot, slot)));
  await sendEmail(email, `${user.firstName} added you to ${reg.teamName ?? "their team"} — ${reg.event.name}`, `<p>Hi ${esc(name.split(" ")[0])},</p><p>You've been added to <b>${esc(reg.teamName)}</b> in <b>${reg.division.name}</b>.</p><p>${link(`/team-invite/${token}`, "Join the team")}</p>`);
  redirect(back(reg.id, "?saved=1"));
}

export async function renameTeam(fd: FormData) {
  const regId = String(fd.get("registrationId"));
  const { reg, isCaptain } = await loadReg(regId);
  if (!isCaptain) err(regId, "Only the captain can rename the team.");
  if (reg.event.editLockAt && reg.event.editLockAt < new Date()) err(regId, "The registration edit deadline has passed.");
  const name = String(fd.get("teamName") ?? "").trim().slice(0, 40);
  if (name) await db.update(schema.registrations).set({ teamName: name }).where(eq(schema.registrations.id, reg.id));
  redirect(back(reg.id, "?saved=1"));
}

export async function withdraw(fd: FormData) {
  const regId = String(fd.get("registrationId"));
  const { reg, isCaptain } = await loadReg(regId);
  if (!isCaptain) err(regId, "Only the captain can withdraw.");
  if (fd.get("confirm") !== "WITHDRAW") err(regId, "Type WITHDRAW to confirm.");
  await db.update(schema.registrations).set({ status: reg.status === "PENDING_PAYMENT" ? "CANCELLED" : "WITHDRAWN" }).where(eq(schema.registrations.id, reg.id));
  redirect("/dashboard?withdrawn=1");
}

export async function acceptTeamInvite(fd: FormData) {
  const token = String(fd.get("token"));
  const user = await requireUser(`/team-invite/${token}`);
  const m = await db.query.teamMembers.findFirst({ where: eq(schema.teamMembers.inviteToken, token) });
  if (!m) redirect("/dashboard");
  await db.update(schema.teamMembers).set({ userId: user.id, accepted: true, name: `${user.firstName} ${user.lastName}` }).where(eq(schema.teamMembers.id, m.id));
  redirect(back(m.registrationId, "?joined=1"));
}

// ── Finals invitations ────────────────────────────────────────────────
export async function respondToInvitation(fd: FormData) {
  const token = String(fd.get("token"));
  const user = await requireUser(`/invitations/${token}`);
  const inv = await db.query.invitations.findFirst({ where: eq(schema.invitations.token, token), with: { sourceReg: { with: { members: true } }, toDivision: true, toEvent: true } });
  if (!inv || inv.sourceReg.captainId !== user.id) redirect("/dashboard?tab=invitations");
  if (fd.get("decision") === "decline") {
    await declineInvitation(token, user.id);
    redirect("/dashboard?tab=invitations&declined=1");
  }
  if (inv.status !== "PENDING" && inv.status !== "ACCEPTED") redirect(`/invitations/${token}`);
  if (inv.expiresAt < new Date()) redirect(`/invitations/${token}`);

  // Create (or re-use) the finals registration, then take payment
  let reg = await db.query.registrations.findFirst({ where: eq(schema.registrations.invitationId, inv.id) });
  if (reg?.status === "CONFIRMED") redirect(back(reg.id));
  if (!reg) {
    [reg] = await db.insert(schema.registrations).values({
      eventId: inv.toEventId, divisionId: inv.toDivisionId, captainId: user.id, teamName: inv.sourceReg.teamName, gymId: inv.sourceReg.gymId,
      amountDuePence: inv.toDivision.pricePence, invitationId: inv.id, waiverAcceptedAt: fd.get("waiver") ? new Date() : null,
    }).returning();
    await db.insert(schema.teamMembers).values(inv.sourceReg.members.map((m) => ({ registrationId: reg!.id, userId: m.userId, email: m.email, name: m.name, slot: m.slot, accepted: m.accepted })));
    await db.update(schema.invitations).set({ status: "ACCEPTED", respondedAt: new Date() }).where(eq(schema.invitations.id, inv.id));
  }
  redirect(await startRegistrationCheckout(reg.id));
}
