"use server";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser, canJudgeOrg } from "@/lib/auth";
import { sendEmail, link, esc } from "@/lib/email";

async function load(scoreId: string) {
  const user = await requireUser("/judge");
  const score = await db.query.scores.findFirst({ where: eq(schema.scores.id, scoreId), with: { workout: true, registration: { with: { event: true, captain: true } } } });
  if (!score || !(await canJudgeOrg(user, score.registration.event.orgId))) redirect("/judge");
  return { user, score };
}

export async function reviewScore(fd: FormData) {
  const { user, score } = await load(String(fd.get("scoreId")));
  const decision = String(fd.get("decision"));
  const note = String(fd.get("judgeNote") ?? "").trim() || null;
  const pct = Math.max(0, Math.min(100, Number(fd.get("penaltyPct") ?? 0))) / 100;
  if ((decision === "penalise" || decision === "reject") && !note) redirect(`/judge/${score.id}?error=${encodeURIComponent("Add a note so the athlete knows why.")}`);
  if (decision === "penalise" && pct <= 0) redirect(`/judge/${score.id}?error=${encodeURIComponent("Enter a penalty percentage.")}`);

  const status = decision === "approve" ? "APPROVED" : decision === "penalise" ? "PENALISED" : "REJECTED";
  await db.update(schema.scores).set({ status, penaltyPct: status === "PENALISED" ? pct : 0, judgeNote: note, judgeId: user.id, reviewedAt: new Date() }).where(eq(schema.scores.id, score.id));

  if (status !== "APPROVED") {
    const r = score.registration;
    await sendEmail(r.captain.email, `${score.workout.name}: your score was ${status === "PENALISED" ? "penalised" : "not accepted"}`,
      `<p>Hi ${esc(r.captain.firstName)},</p><p>The judges reviewed your <b>${score.workout.name}</b> submission for <b>${r.event.name}</b>.</p>
       <p><b>${status === "PENALISED" ? `Penalty: ${Math.round(pct * 100)}%` : "Score rejected"}</b><br/>${esc(note)}</p>
       <p>You have ${r.event.appealWindowHours} hours to appeal.</p><p>${link(`/dashboard/registrations/${r.id}`, "View & appeal")}</p>`);
  }
  redirect(String(fd.get("next") || "/judge"));
}

export async function resolveAppeal(fd: FormData) {
  const { user, score } = await load(String(fd.get("scoreId")));
  const upheld = fd.get("decision") === "uphold";
  const note = String(fd.get("judgeNote") ?? "").trim();
  await db.update(schema.scores).set({
    appealStatus: upheld ? "UPHELD" : "DISMISSED",
    ...(upheld ? { status: "APPROVED", penaltyPct: 0 } : {}),
    judgeNote: note ? `${score.judgeNote ?? ""}\nAppeal: ${note}`.trim() : score.judgeNote,
    judgeId: user.id,
  }).where(eq(schema.scores.id, score.id));
  await sendEmail(score.registration.captain.email, `Appeal ${upheld ? "upheld" : "dismissed"} — ${score.workout.name}`,
    `<p>Your appeal for <b>${score.workout.name}</b> was <b>${upheld ? "upheld — the penalty has been removed" : "dismissed — the original decision stands"}</b>.</p>${note ? `<p>${esc(note)}</p>` : ""}`);
  redirect("/judge?tab=appeals");
}
