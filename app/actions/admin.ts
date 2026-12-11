"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireEventAdmin, requireOrgAdmin, requireUser, hashPassword } from "@/lib/auth";
import { fromLocalInput, slugify } from "@/lib/format";
import { parseTime } from "@/lib/scoring";
import { divisionLeaderboard, workoutAppliesTo } from "@/lib/leaderboard";
import { runInvitations } from "@/lib/invitations";
import { refundRegistration, stripe, stripeEnabled } from "@/lib/payments";
import { randomBytes } from "node:crypto";
import { generateScorecard } from "@/lib/scorecard";
import { textToSections } from "@/lib/scorecard/rules";
import { computeTotalReps, type Scorecard } from "@/lib/scorecard/types";

const str = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === "string" && v.trim() ? v.trim() : null; };
const int = (fd: FormData, k: string) => { const v = str(fd, k); if (v == null) return null; const n = Math.round(Number(v)); return Number.isFinite(n) ? n : null; };
const pence = (fd: FormData, k: string) => { const v = str(fd, k); if (v == null) return null; const n = Math.round(Number(v.replace(/[£,]/g, "")) * 100); return Number.isFinite(n) ? n : null; };
const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true" || fd.get(k) === "1";
function to(path: string, msg?: string): never {
  redirect(msg ? `${path}${path.includes("?") ? "&" : "?"}msg=${encodeURIComponent(msg)}` : path);
}

// ── Events ─────────────────────────────────────────────────────────────
function eventFields(fd: FormData) {
  return {
    name: str(fd, "name")!,
    seriesId: str(fd, "seriesId"),
    kind: (str(fd, "kind") ?? "IN_PERSON") as "IN_PERSON" | "ONLINE_QUALIFIER",
    entryMode: (str(fd, "entryMode") ?? "OPEN") as "OPEN" | "INVITE_ONLY",
    startsAt: fromLocalInput(str(fd, "startsAt"))!,
    endsAt: fromLocalInput(str(fd, "endsAt"))!,
    regOpensAt: fromLocalInput(str(fd, "regOpensAt")),
    regClosesAt: fromLocalInput(str(fd, "regClosesAt")),
    editLockAt: fromLocalInput(str(fd, "editLockAt")),
    venue: str(fd, "venue"), address: str(fd, "address"), city: str(fd, "city"),
    summary: str(fd, "summary"), description: str(fd, "description"),
    heroImageUrl: str(fd, "heroImageUrl"), logoUrl: str(fd, "logoUrl"),
    refundPolicy: str(fd, "refundPolicy") ?? "Ticket purchases are final and non-refundable.",
    waiverText: str(fd, "waiverText"),
    scoringMethod: (str(fd, "scoringMethod") ?? "RANK_POINTS") as "RANK_POINTS" | "TABLE_POINTS",
    lateFeePence: pence(fd, "lateFee") ?? 500,
    appealWindowHours: int(fd, "appealWindowHours") ?? 24,
    inviteExpiryDays: int(fd, "inviteExpiryDays") ?? 7,
  };
}

export async function createEvent(fd: FormData) {
  const orgId = String(fd.get("orgId"));
  await requireOrgAdmin(orgId);
  const f = eventFields(fd);
  if (!f.name || !f.startsAt || !f.endsAt) to("/admin/events/new", "Name, start and end are required");
  let slug = slugify(str(fd, "slug") ?? `${f.name}`);
  if (await db.query.events.findFirst({ where: eq(schema.events.slug, slug) })) slug = `${slug}-${randomBytes(2).toString("hex")}`;
  const [ev] = await db.insert(schema.events).values({ ...f, orgId, slug, status: "DRAFT" }).returning();
  // Optionally copy divisions & workouts from an existing event
  const copyFrom = str(fd, "copyFrom");
  if (copyFrom) {
    const src = await db.query.events.findFirst({ where: eq(schema.events.id, copyFrom), with: { divisions: true, workouts: true, faqs: true } });
    if (src && src.orgId === orgId) {
      if (src.divisions.length) await db.insert(schema.divisions).values(src.divisions.map(({ id: _i, eventId: _e, ...d }) => ({ ...d, eventId: ev.id })));
      if (src.workouts.length) await db.insert(schema.workouts).values(src.workouts.map(({ id: _i, eventId: _e, divisionIds: _d, releaseAt: _r, deadlineAt: _dl, ...w }) => ({ ...w, eventId: ev.id })));
      if (src.faqs.length) await db.insert(schema.faqs).values(src.faqs.map(({ id: _i, eventId: _e, ...q }) => ({ ...q, eventId: ev.id })));
      if (!f.description) await db.update(schema.events).set({ description: src.description, summary: f.summary ?? src.summary, waiverText: f.waiverText ?? src.waiverText }).where(eq(schema.events.id, ev.id));
    }
  }
  to(`/admin/events/${ev.id}`, "Event created as a draft");
}

export async function updateEvent(fd: FormData) {
  const id = String(fd.get("eventId"));
  const { event } = await requireEventAdmin(id);
  const f = eventFields(fd);
  const slug = slugify(str(fd, "slug") ?? event.slug);
  if (slug !== event.slug && (await db.query.events.findFirst({ where: eq(schema.events.slug, slug) }))) to(`/admin/events/${id}`, "That URL is taken");
  await db.update(schema.events).set({ ...f, slug, leaderboardPublic: bool(fd, "leaderboardPublic"), scoresLocked: bool(fd, "scoresLocked") }).where(eq(schema.events.id, id));
  revalidatePath(`/events/${slug}`);
  to(`/admin/events/${id}`, "Saved");
}

export async function setEventStatus(fd: FormData) {
  const id = String(fd.get("eventId"));
  await requireEventAdmin(id);
  const status = String(fd.get("status")) as "DRAFT" | "PUBLISHED" | "COMPLETED";
  await db.update(schema.events).set({ status }).where(eq(schema.events.id, id));
  to(`/admin/events/${id}`, `Status: ${status.toLowerCase()}`);
}

export async function deleteEvent(fd: FormData) {
  const id = String(fd.get("eventId"));
  const { event } = await requireEventAdmin(id);
  const paid = await db.$count(schema.registrations, and(eq(schema.registrations.eventId, id), eq(schema.registrations.status, "CONFIRMED")));
  if (paid > 0 && !event.isDemo) to(`/admin/events/${id}`, "Can't delete an event with confirmed entries — refund or withdraw them first");
  if (fd.get("confirm") !== event.slug) to(`/admin/events/${id}`, "Type the event URL slug to confirm");
  await db.delete(schema.events).where(eq(schema.events.id, id));
  to("/admin", "Event deleted");
}

// ── FAQs & schedule ────────────────────────────────────────────────────
export async function saveFaq(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  await requireEventAdmin(eventId);
  const id = str(fd, "id");
  if (fd.get("delete") && id) await db.delete(schema.faqs).where(eq(schema.faqs.id, id));
  else {
    const q = str(fd, "question"), a = str(fd, "answer");
    if (!q || !a) to(`/admin/events/${eventId}`, "Question and answer required");
    if (id) await db.update(schema.faqs).set({ question: q!, answer: a! }).where(eq(schema.faqs.id, id));
    else await db.insert(schema.faqs).values({ eventId, question: q!, answer: a!, sort: 99 });
  }
  to(`/admin/events/${eventId}#faqs`, "FAQs updated");
}

export async function saveScheduleItem(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  await requireEventAdmin(eventId);
  const id = str(fd, "id");
  if (fd.get("delete") && id) await db.delete(schema.scheduleItems).where(eq(schema.scheduleItems.id, id));
  else {
    const title = str(fd, "title"), at = fromLocalInput(str(fd, "startsAt"));
    if (!title || !at) to(`/admin/events/${eventId}/heats`, "Title and time required");
    await db.insert(schema.scheduleItems).values({ eventId, title: title!, startsAt: at!, endsAt: fromLocalInput(str(fd, "endsAt")), note: str(fd, "note") });
  }
  to(`/admin/events/${eventId}/heats`, "Schedule updated");
}

// ── Divisions ─────────────────────────────────────────────────────────
export async function saveDivision(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  await requireEventAdmin(eventId);
  const id = str(fd, "id");
  const back = `/admin/events/${eventId}/divisions`;
  if (fd.get("delete") && id) {
    const n = await db.$count(schema.registrations, eq(schema.registrations.divisionId, id));
    if (n > 0) to(back, "That division has registrations — move or cancel them first");
    await db.delete(schema.divisions).where(eq(schema.divisions.id, id));
    to(back, "Division deleted");
  }
  const vals = {
    name: str(fd, "name")!, teamSize: int(fd, "teamSize") ?? 1,
    gender: (str(fd, "gender") ?? "OPEN") as "OPEN" | "MALE" | "FEMALE" | "MIXED",
    minAge: int(fd, "minAge"), maxAge: int(fd, "maxAge"), minCombinedAge: int(fd, "minCombinedAge"),
    pricePence: pence(fd, "price") ?? 0,
    instalmentCount: int(fd, "instalmentCount"), instalmentPence: pence(fd, "instalmentPrice"),
    capacity: int(fd, "capacity"), standards: str(fd, "standards"), competesOn: str(fd, "competesOn"), sort: int(fd, "sort") ?? 0,
  };
  if (!vals.name) to(back, "Name required");
  if ((vals.instalmentCount ?? 0) > 1 !== (vals.instalmentPence ?? 0) > 0) to(back, "Instalments need both a count and a monthly amount");
  if (id) await db.update(schema.divisions).set(vals).where(eq(schema.divisions.id, id));
  else await db.insert(schema.divisions).values({ ...vals, eventId });
  to(back, "Division saved");
}

// ── Workouts ──────────────────────────────────────────────────────────
export async function saveWorkout(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  await requireEventAdmin(eventId);
  const id = str(fd, "id");
  const back = `/admin/events/${eventId}/workouts`;
  if (fd.get("delete") && id) { await db.delete(schema.workouts).where(eq(schema.workouts.id, id)); to(back, "Workout deleted"); }
  const cap = str(fd, "timeCap");
  const vals = {
    name: str(fd, "name")!, description: str(fd, "description"),
    scoreType: (str(fd, "scoreType") ?? "TIME") as typeof schema.workouts.$inferInsert.scoreType,
    teamScoring: (str(fd, "teamScoring") ?? "TEAM_SINGLE") as "TEAM_SINGLE" | "SUM_INDIVIDUAL",
    timeCapSecs: cap ? parseTime(cap) : null, totalReps: int(fd, "totalReps"),
    hasTiebreak: bool(fd, "hasTiebreak"), requiresVideo: bool(fd, "requiresVideo"),
    releaseAt: fromLocalInput(str(fd, "releaseAt")), deadlineAt: fromLocalInput(str(fd, "deadlineAt")),
    sort: int(fd, "sort") ?? 0, weight: Number(str(fd, "weight") ?? 1) || 1,
    divisionIds: fd.getAll("divisionIds").map(String).filter(Boolean).join(",") || null,
  };
  if (!vals.name) to(back, "Name required");
  if (vals.scoreType === "TIME_CAP_REPS" && !vals.timeCapSecs) to(back, "Capped workouts need a time cap");
  let workoutId = id;
  let rebuild = true;
  if (id) {
    const before = await db.query.workouts.findFirst({ where: eq(schema.workouts.id, id) });
    // only rebuild the scorecard when something it depends on changed
    rebuild = !before?.scorecard || before.description !== vals.description || before.name !== vals.name || before.scoreType !== vals.scoreType || before.timeCapSecs !== vals.timeCapSecs || before.divisionIds !== vals.divisionIds;
    if (rebuild && before?.scorecardSource === "manual") await db.update(schema.workouts).set({ scorecardSource: null }).where(eq(schema.workouts.id, id));
    await db.update(schema.workouts).set({ ...vals, ...(rebuild ? { scorecardStatus: "PENDING" } : {}) }).where(eq(schema.workouts.id, id));
  } else {
    const [row] = await db.insert(schema.workouts).values({ ...vals, eventId, scorecardStatus: "PENDING" }).returning({ id: schema.workouts.id });
    workoutId = row.id;
  }
  if (rebuild && workoutId && vals.description) after(() => generateScorecard(workoutId!).catch((e) => console.error("[scorecard]", e)));
  else if (rebuild && workoutId) await db.update(schema.workouts).set({ scorecardStatus: "NONE" }).where(eq(schema.workouts.id, workoutId));
  to(back, rebuild && vals.description ? "Workout saved — scorecard is being built (refresh in a few seconds)" : "Workout saved");
}

// ── Judge scorecards ──────────────────────────────────────────────────
export async function rebuildScorecard(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  await requireEventAdmin(eventId);
  const workoutId = String(fd.get("workoutId"));
  const w = await db.query.workouts.findFirst({ where: eq(schema.workouts.id, workoutId) });
  if (!w || w.eventId !== eventId) to(`/admin/events/${eventId}/workouts`, "Workout not found");
  await db.update(schema.workouts).set({ scorecardSource: null }).where(eq(schema.workouts.id, workoutId));
  await generateScorecard(workoutId);
  to(`/admin/events/${eventId}/workouts#w-${workoutId}`, "Scorecard rebuilt");
}

export async function saveScorecardEdits(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  await requireEventAdmin(eventId);
  const workoutId = String(fd.get("workoutId"));
  const w = await db.query.workouts.findFirst({ where: eq(schema.workouts.id, workoutId) });
  if (!w?.scorecard || w.eventId !== eventId) to(`/admin/events/${eventId}/workouts`, "Build the scorecard first");
  const sections = textToSections(String(fd.get("rows") ?? ""));
  if (!sections.length) to(`/admin/events/${eventId}/workouts#w-${workoutId}`, "Add at least one movement row");
  const sc: Scorecard = {
    ...w!.scorecard!,
    title: str(fd, "title") ?? w!.scorecard!.title,
    summary: str(fd, "summary") ?? "",
    format: (str(fd, "format") ?? w!.scorecard!.format) as Scorecard["format"],
    scoreInstructions: str(fd, "scoreInstructions") ?? "",
    tiebreak: str(fd, "tiebreak"),
    teamNote: str(fd, "teamNote"),
    divisionNotes: (str(fd, "divisionNotes") ?? "").split("\n").map((l) => l.split(":")).filter((p) => p.length > 1 && p[0].trim()).map(([d, ...n]) => ({ division: d.trim(), note: n.join(":").trim() })),
    recordSplits: bool(fd, "recordSplits"),
    sections,
  };
  sc.totalReps = int(fd, "totalReps") ?? computeTotalReps(sc);
  await db.update(schema.workouts).set({ scorecard: sc, scorecardSource: "manual", scorecardStatus: "READY", scorecardError: null, scorecardUpdatedAt: new Date(), ...(w!.scoreType === "TIME_CAP_REPS" && sc.totalReps ? { totalReps: sc.totalReps } : {}) }).where(eq(schema.workouts.id, workoutId));
  to(`/admin/events/${eventId}/workouts#w-${workoutId}`, "Scorecard saved");
}

// ── Registrations ─────────────────────────────────────────────────────
export async function adminRegistrationAction(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  await requireEventAdmin(eventId);
  const regId = String(fd.get("registrationId"));
  const reg = await db.query.registrations.findFirst({ where: eq(schema.registrations.id, regId) });
  const back = String(fd.get("back") || `/admin/events/${eventId}/registrations`);
  if (!reg || reg.eventId !== eventId) to(back, "Registration not found");
  switch (fd.get("op")) {
    case "checkin": await db.update(schema.registrations).set({ checkedInAt: reg.checkedInAt ? null : new Date() }).where(eq(schema.registrations.id, regId)); break;
    case "withdraw": await db.update(schema.registrations).set({ status: "WITHDRAWN" }).where(eq(schema.registrations.id, regId)); break;
    case "reinstate": await db.update(schema.registrations).set({ status: "CONFIRMED" }).where(eq(schema.registrations.id, regId)); break;
    case "refund":
      if (fd.get("confirm") !== "REFUND") to(back, "Type REFUND to confirm");
      await refundRegistration(regId); break;
    case "move": {
      const divisionId = String(fd.get("divisionId"));
      await db.update(schema.registrations).set({ divisionId }).where(eq(schema.registrations.id, regId)); break;
    }
    case "bib": await db.update(schema.registrations).set({ bib: int(fd, "bib") }).where(eq(schema.registrations.id, regId)); break;
  }
  to(back, "Updated");
}

export async function addCompEntry(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  await requireEventAdmin(eventId);
  const back = `/admin/events/${eventId}/registrations`;
  const email = str(fd, "email")?.toLowerCase();
  const divisionId = str(fd, "divisionId");
  if (!email || !divisionId) to(back, "Email and division required");
  let user = await db.query.users.findFirst({ where: eq(schema.users.email, email!) });
  if (!user) {
    [user] = await db.insert(schema.users).values({ email: email!, passwordHash: await hashPassword(randomBytes(16).toString("hex")), firstName: str(fd, "firstName") ?? "Athlete", lastName: str(fd, "lastName") ?? "" }).returning();
  }
  const div = await db.query.divisions.findFirst({ where: eq(schema.divisions.id, divisionId!) });
  const [reg] = await db.insert(schema.registrations).values({ eventId, divisionId: divisionId!, captainId: user.id, teamName: str(fd, "teamName"), status: "CONFIRMED", amountDuePence: 0, waiverAcceptedAt: null }).returning();
  await db.insert(schema.teamMembers).values({ registrationId: reg.id, userId: user.id, email: user.email, name: `${user.firstName} ${user.lastName}`.trim(), slot: 0, accepted: true });
  for (let i = 1; i < (div?.teamSize ?? 1); i++) await db.insert(schema.teamMembers).values({ registrationId: reg.id, email: `tbc-${reg.id}-${i}@placeholder.local`, name: `Teammate ${i + 1} (TBC)`, slot: i });
  to(back, "Complimentary entry added");
}

// ── Scores (floor entry) ──────────────────────────────────────────────
export async function saveFloorScores(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  const { user } = await requireEventAdmin(eventId);
  const workoutId = String(fd.get("workoutId"));
  const divisionId = String(fd.get("divisionId"));
  const workout = await db.query.workouts.findFirst({ where: eq(schema.workouts.id, workoutId) });
  if (!workout || workout.eventId !== eventId || !workoutAppliesTo(workout, divisionId)) to(`/admin/events/${eventId}/scores`, "Workout not found");
  const keys = fd.getAll("key").map(String); // "<regId>:<slot>"
  let saved = 0, cleared = 0;
  const errors: string[] = [];
  for (const key of keys) {
    const [regId, slotStr] = key.split(":");
    const slot = Number(slotStr);
    const raw = (k: string) => str(fd, `${k}_${key}`);
    const capped = bool(fd, `capped_${key}`);
    const main = raw("main");
    const existing = await db.query.scores.findFirst({ where: and(eq(schema.scores.registrationId, regId), eq(schema.scores.workoutId, workoutId), eq(schema.scores.memberSlot, slot)) });
    if (!main && !capped) {
      if (existing && fd.get(`clear_${key}`)) { await db.delete(schema.scores).where(eq(schema.scores.id, existing.id)); cleared++; }
      continue;
    }
    const v: Partial<typeof schema.scores.$inferInsert> = { timeSecs: null, value: null, capped: false, repsShort: null };
    if (workout.scoreType === "TIME" || workout.scoreType === "TIME_CAP_REPS") {
      if (capped) { v.capped = true; v.repsShort = Number(raw("reps") ?? main ?? 0); }
      else { const t = parseTime(main!); if (t == null) { errors.push(key); continue; } v.timeSecs = t; }
    } else {
      const n = Number(main); if (!Number.isFinite(n)) { errors.push(key); continue; } v.value = n;
    }
    const tb = raw("tb"); v.tiebreakSecs = tb ? parseTime(tb) : null;
    const row = { ...v, status: "APPROVED" as const, judgeId: user.id, reviewedAt: new Date() };
    if (existing) await db.update(schema.scores).set(row).where(eq(schema.scores.id, existing.id));
    else await db.insert(schema.scores).values({ ...row, registrationId: regId, workoutId, memberSlot: slot });
    saved++;
  }
  revalidatePath(`/events`);
  to(`/admin/events/${eventId}/scores?w=${workoutId}&d=${divisionId}`, `${saved} saved${cleared ? `, ${cleared} cleared` : ""}${errors.length ? ` — ${errors.length} couldn't be read (use mm:ss for times)` : ""}`);
}

// ── Heats ─────────────────────────────────────────────────────────────
export async function generateHeats(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  await requireEventAdmin(eventId);
  const back = `/admin/events/${eventId}/heats`;
  const workoutId = str(fd, "workoutId");
  const divisionIds = fd.getAll("divisionIds").map(String);
  const start = fromLocalInput(str(fd, "startsAt"));
  const lanes = int(fd, "lanes") ?? 10;
  const gap = int(fd, "gapMinutes") ?? 15;
  const order = str(fd, "order") ?? "rank";
  if (!start || !divisionIds.length) to(back, "Pick at least one division and a start time");
  let t = start!.getTime(), made = 0;
  for (const divisionId of divisionIds) {
    const div = await db.query.divisions.findFirst({ where: eq(schema.divisions.id, divisionId) });
    let regs = await db.query.registrations.findMany({ where: and(eq(schema.registrations.eventId, eventId), eq(schema.registrations.divisionId, divisionId), eq(schema.registrations.status, "CONFIRMED")) });
    if (order === "rank") {
      // weakest first, leaders in the final heat
      const lb = await divisionLeaderboard(eventId, divisionId, { admin: true });
      const pos = new Map(lb.rows.map((r, i) => [r.entryId, i]));
      regs = regs.sort((a, b) => (pos.get(b.id) ?? 999) - (pos.get(a.id) ?? 999));
    } else if (order === "random") regs = regs.sort(() => Math.random() - 0.5);
    for (let i = 0, h = 1; i < regs.length; i += lanes, h++) {
      const [heat] = await db.insert(schema.heats).values({ eventId, workoutId, divisionId, name: `${div?.name ?? "Heat"} — Heat ${h}`, startsAt: new Date(t), lanes }).returning();
      await db.insert(schema.heatSlots).values(regs.slice(i, i + lanes).map((r, j) => ({ heatId: heat.id, registrationId: r.id, lane: j + 1 })));
      t += gap * 60_000; made++;
    }
  }
  to(back, `${made} heats created`);
}

export async function deleteHeats(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  await requireEventAdmin(eventId);
  const id = str(fd, "heatId");
  if (id) await db.delete(schema.heats).where(and(eq(schema.heats.id, id), eq(schema.heats.eventId, eventId)));
  else if (fd.get("all") === "1") await db.delete(schema.heats).where(eq(schema.heats.eventId, eventId));
  to(`/admin/events/${eventId}/heats`, "Heats removed");
}

// ── Invitations ───────────────────────────────────────────────────────
export async function saveInviteRule(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  await requireEventAdmin(eventId);
  const back = `/admin/events/${eventId}/invitations`;
  const id = str(fd, "id");
  if (fd.get("delete") && id) { await db.delete(schema.inviteRules).where(eq(schema.inviteRules.id, id)); to(back, "Rule removed"); }
  const fromDivisionId = str(fd, "fromDivisionId"), toDivisionId = str(fd, "toDivisionId");
  const fromRank = int(fd, "fromRank"), toRank = int(fd, "toRank");
  if (!fromDivisionId || !toDivisionId || !fromRank || !toRank || toRank < fromRank) to(back, "Complete every field (places from ≤ to)");
  if (id) await db.update(schema.inviteRules).set({ fromDivisionId: fromDivisionId!, toDivisionId: toDivisionId!, fromRank: fromRank!, toRank: toRank! }).where(eq(schema.inviteRules.id, id));
  else await db.insert(schema.inviteRules).values({ fromDivisionId: fromDivisionId!, toDivisionId: toDivisionId!, fromRank: fromRank!, toRank: toRank! });
  to(back, "Rule saved");
}

export async function issueInvitations(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  await requireEventAdmin(eventId);
  const toEventId = String(fd.get("toEventId"));
  const r = await runInvitations(eventId, toEventId);
  to(`/admin/events/${eventId}/invitations`, `${r.issued} invitations sent${r.upgraded ? `, ${r.upgraded} moved up a tier` : ""}`);
}

// ── Discount codes ────────────────────────────────────────────────────
export async function saveCode(fd: FormData) {
  const eventId = String(fd.get("eventId"));
  const { event } = await requireEventAdmin(eventId);
  const back = `/admin/events/${eventId}/codes`;
  const id = str(fd, "id");
  if (fd.get("delete") && id) { await db.delete(schema.discountCodes).where(eq(schema.discountCodes.id, id)); to(back, "Code deleted"); }
  const code = (str(fd, "code") ?? randomBytes(3).toString("hex")).toUpperCase().replace(/[^A-Z0-9-]/g, "");
  if (await db.query.discountCodes.findFirst({ where: eq(schema.discountCodes.code, code) })) to(back, "That code already exists");
  await db.insert(schema.discountCodes).values({
    orgId: event.orgId, eventId: fd.get("allEvents") ? null : eventId, code,
    percentOff: int(fd, "percentOff"), amountOffPence: pence(fd, "amountOff"), maxUses: int(fd, "maxUses"),
    expiresAt: fromLocalInput(str(fd, "expiresAt")), note: str(fd, "note"),
  });
  to(back, `Code ${code} created`);
}

// ── Organisation settings ─────────────────────────────────────────────
export async function updateOrg(fd: FormData) {
  const orgId = String(fd.get("orgId"));
  await requireOrgAdmin(orgId);
  await db.update(schema.organisations).set({
    name: str(fd, "name")!, contactEmail: str(fd, "contactEmail")!, brandColor: str(fd, "brandColor") ?? "#2F91F5",
    instagram: str(fd, "instagram")?.replace(/^@/, "") ?? null, website: str(fd, "website"), shopifyDomain: str(fd, "shopifyDomain"),
    gymIncentiveEvery: int(fd, "gymIncentiveEvery") ?? 0,
  }).where(eq(schema.organisations.id, orgId));
  to(`/admin/settings?org=${orgId}`, "Saved");
}

export async function addMember(fd: FormData) {
  const orgId = String(fd.get("orgId"));
  await requireOrgAdmin(orgId);
  const email = str(fd, "email")?.toLowerCase();
  const role = (str(fd, "role") ?? "JUDGE") as "OWNER" | "ADMIN" | "JUDGE";
  const user = email ? await db.query.users.findFirst({ where: eq(schema.users.email, email) }) : null;
  if (!user) to(`/admin/settings?org=${orgId}`, "No account with that email — ask them to sign up first");
  await db.insert(schema.orgMembers).values({ orgId, userId: user!.id, role }).onConflictDoUpdate({ target: [schema.orgMembers.orgId, schema.orgMembers.userId], set: { role } });
  to(`/admin/settings?org=${orgId}`, `${user!.firstName} added as ${role.toLowerCase()}`);
}

export async function removeMember(fd: FormData) {
  const orgId = String(fd.get("orgId"));
  const { user } = await requireOrgAdmin(orgId);
  const memberId = String(fd.get("memberId"));
  const m = await db.query.orgMembers.findFirst({ where: eq(schema.orgMembers.id, memberId) });
  if (m?.userId === user.id) to(`/admin/settings?org=${orgId}`, "You can't remove yourself");
  await db.delete(schema.orgMembers).where(and(eq(schema.orgMembers.id, memberId), eq(schema.orgMembers.orgId, orgId)));
  to(`/admin/settings?org=${orgId}`, "Removed");
}

export async function createOrganisation(fd: FormData) {
  const user = await requireUser("/admin");
  if (user.role !== "SUPERADMIN") to("/admin", "Only platform admins can add organisers");
  const name = str(fd, "name"), contactEmail = str(fd, "contactEmail");
  if (!name || !contactEmail) to("/admin/settings", "Name and email required");
  const [org] = await db.insert(schema.organisations).values({ name: name!, contactEmail: contactEmail!, slug: `${slugify(name!)}-${randomBytes(2).toString("hex")}`, platformFeeBps: int(fd, "feeBps") }).returning();
  const owner = await db.query.users.findFirst({ where: eq(schema.users.email, contactEmail!.toLowerCase()) });
  if (owner) await db.insert(schema.orgMembers).values({ orgId: org.id, userId: owner.id, role: "OWNER" }).onConflictDoNothing();
  to(`/admin/settings?org=${org.id}`, `${name} created${owner ? "" : " — add an owner once they've signed up"}`);
}

export async function startStripeConnect(fd: FormData) {
  const orgId = String(fd.get("orgId"));
  const { org } = await requireOrgAdmin(orgId);
  if (!stripeEnabled()) to(`/admin/settings?org=${orgId}`, "Add STRIPE_SECRET_KEY first");
  const s = stripe();
  let acct = org.stripeAccountId;
  if (!acct) {
    const a = await s.accounts.create({ type: "express", country: "GB", email: org.contactEmail, business_profile: { name: org.name }, capabilities: { card_payments: { requested: true }, transfers: { requested: true } } });
    acct = a.id;
    await db.update(schema.organisations).set({ stripeAccountId: acct }).where(eq(schema.organisations.id, orgId));
  }
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const link = await s.accountLinks.create({ account: acct, type: "account_onboarding", refresh_url: `${base}/admin/settings?org=${orgId}`, return_url: `${base}/api/stripe/connect/return?org=${orgId}` });
  redirect(link.url);
}

