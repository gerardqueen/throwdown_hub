import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Container, Chip, Notice, SectionTitle } from "@/components/ui";
import { dateRange, fmtDateTime, money } from "@/lib/format";
import { formatTime, scoreTypeLabel } from "@/lib/scoring";
import { workoutAppliesTo, workoutIsReleased, placingFor } from "@/lib/leaderboard";
import { hasLateUnlock } from "@/lib/payments";
import { resumePayment } from "@/app/actions/register";
import { appealScore, payLateFee, renameTeam, submitScore, updateTeammate, withdraw } from "@/app/actions/athlete";

export const dynamic = "force-dynamic";

type Score = typeof schema.scores.$inferSelect;
type Workout = typeof schema.workouts.$inferSelect;

function scoreText(s: Score, w: Workout) {
  if (w.scoreType === "TIME" || w.scoreType === "TIME_CAP_REPS") return s.capped ? `CAP +${s.repsShort}` : s.timeSecs != null ? formatTime(s.timeSecs) : "—";
  const unit = { REPS: "reps", LOAD: "kg", DISTANCE: "m", CALORIES: "cal", POINTS: "pts" }[w.scoreType as "REPS"];
  return `${s.value} ${unit}`;
}

const statusTone = { SUBMITTED: "warn", APPROVED: "ok", PENALISED: "bad", REJECTED: "bad" } as const;
const statusLabel = { SUBMITTED: "Awaiting judge", APPROVED: "Approved", PENALISED: "Penalised", REJECTED: "Rejected" } as const;

export default async function ManageRegistration({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser(`/dashboard/registrations/${id}`);
  const reg = await db.query.registrations.findFirst({
    where: eq(schema.registrations.id, id),
    with: {
      event: { with: { series: true, workouts: { orderBy: (w, { asc }) => [asc(w.sort)] }, org: true } },
      division: true, members: { orderBy: (m, { asc }) => [asc(m.slot)] }, scores: true, gym: true,
      heatSlots: { with: { heat: { with: { workout: true } } } },
      payments: true,
    },
  });
  if (!reg) notFound();
  const isCaptain = reg.captainId === user.id;
  const mySlot = reg.members.find((m) => m.userId === user.id)?.slot;
  if (!isCaptain && mySlot == null && user.role !== "SUPERADMIN") redirect("/dashboard");

  const e = reg.event;
  const now = new Date();
  const workouts = e.workouts.filter((w) => workoutAppliesTo(w, reg.divisionId));
  const editable = !e.editLockAt || e.editLockAt > now;
  const placing = reg.status === "CONFIRMED" ? await placingFor(reg.id) : null;
  const slots = (w: Workout) => (w.teamScoring === "SUM_INDIVIDUAL" && reg.division.teamSize > 1 ? reg.members.map((m) => m.slot) : [0]);
  const unlocks = Object.fromEntries(await Promise.all(workouts.map(async (w) => [w.id, await hasLateUnlock(reg.id, w.id)] as const)));
  const paid = reg.payments.filter((p) => p.status === "PAID");

  return (
    <Container className="max-w-5xl" >
      <div style={{ ["--accent" as string]: e.series?.accent ?? "#2F91F5" }}>
        <div className="mt-8"><Link href="/dashboard" className="font-mono text-xs uppercase tracking-[.14em] text-chalk-dim hover:text-chalk">← My competitions</Link></div>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-6 border-b border-ink-600 pb-6">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[.16em] accent">{e.series?.name ?? "Event"} · {dateRange(e.startsAt, e.endsAt)}</div>
            <h1 className="h-display mt-1 text-5xl">{e.name}</h1>
            <div className="mt-2 text-chalk-dim">{reg.division.name}{reg.teamName ? ` · ${reg.teamName}` : ""}{reg.gym ? ` · ${reg.gym.name}` : ""}</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {reg.status === "CONFIRMED" && <Chip tone="ok">Confirmed</Chip>}
            {reg.status === "PENDING_PAYMENT" && <Chip tone="warn">Payment due</Chip>}
            {reg.status === "WITHDRAWN" && <Chip tone="bad">Withdrawn</Chip>}
            {placing?.rank && <Link href={`/events/${e.slug}/leaderboard?d=${reg.divisionId}`} className="chip border-accent accent">Currently {placing.rank} / {placing.field}</Link>}
            <Link href={`/events/${e.slug}`} className="btn-ghost btn-sm">Event page</Link>
          </div>
        </div>

        <div className="mt-6 space-y-2">
          {sp.paid && <Notice tone="ok">Payment received{sp.demo ? " (demo mode — no card charged)" : ""}. You're in! A confirmation email is on its way.</Notice>}
          {sp.submitted && <Notice tone="ok">Score submitted. Judges review all videos after the deadline.</Notice>}
          {sp.appealed && <Notice tone="ok">Appeal sent to the head judge.</Notice>}
          {sp.late && <Notice tone="ok">Late fee paid — you can now submit or amend that workout.</Notice>}
          {sp.joined && <Notice tone="ok">You've joined the team.</Notice>}
          {sp.saved && <Notice tone="ok">Saved.</Notice>}
          {sp.error && <Notice tone="bad">{sp.error}</Notice>}
        </div>

        {/* Payment */}
        {reg.status === "PENDING_PAYMENT" && isCaptain && (
          <div className="card mt-6 flex flex-wrap items-center justify-between gap-4 p-5">
            <div><div className="eyebrow">Payment due</div><div className="font-display text-3xl font-black">{money(reg.amountDuePence)}</div><div className="text-xs text-chalk-dim">Your place isn't held until payment is complete.</div></div>
            <form action={resumePayment}><input type="hidden" name="registrationId" value={reg.id} /><button className="btn-primary">Pay now</button></form>
          </div>
        )}

        {/* Heats */}
        {reg.heatSlots.length > 0 && (
          <>
            <SectionTitle>Your heats</SectionTitle>
            <div className="grid gap-2 sm:grid-cols-2">
              {reg.heatSlots.sort((a, b) => a.heat.startsAt.getTime() - b.heat.startsAt.getTime()).map((s) => (
                <div key={s.id} className="card flex items-center justify-between p-4">
                  <div><div className="font-semibold">{s.heat.workout?.name ?? s.heat.name}</div><div className="text-xs text-chalk-dim">{s.heat.name} · {fmtDateTime(s.heat.startsAt)}</div></div>
                  <div className="text-right"><div className="eyebrow">Lane</div><div className="font-display text-3xl font-black">{s.lane}</div></div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Workouts & scores */}
        {workouts.length > 0 && (
          <>
            <SectionTitle right={<Link href={`/events/${e.slug}/leaderboard?d=${reg.divisionId}`} className="text-xs font-bold uppercase tracking-[.12em] text-chalk-dim hover:text-chalk">Leaderboard →</Link>}>
              {e.kind === "ONLINE_QUALIFIER" ? "Submit scores" : "Your scores"}
            </SectionTitle>
            <div className="grid gap-4">
              {workouts.map((w) => {
                const released = workoutIsReleased(w, now);
                const past = !!w.deadlineAt && w.deadlineAt < now;
                const open = released && (!past || unlocks[w.id]) && !e.scoresLocked && reg.status === "CONFIRMED";
                return (
                  <div key={w.id} className="card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="h-display text-2xl">{w.name}</div>
                        <div className="text-xs text-chalk-dim">{scoreTypeLabel(w.scoreType)}{w.timeCapSecs ? ` · ${formatTime(w.timeCapSecs)} cap` : ""}{w.teamScoring === "SUM_INDIVIDUAL" && reg.division.teamSize > 1 ? " · each athlete submits — team total counts" : ""}</div>
                      </div>
                      <div className="text-right text-xs">
                        {!released && w.releaseAt && <Chip>Releases {fmtDateTime(w.releaseAt)}</Chip>}
                        {released && w.deadlineAt && <Chip tone={past ? "neutral" : "accent"}>{past ? "Closed" : "Deadline"} {fmtDateTime(w.deadlineAt)}</Chip>}
                      </div>
                    </div>
                    {released && w.description && <details className="mt-3 text-sm text-chalk/80"><summary className="cursor-pointer text-xs uppercase tracking-[.12em] text-chalk-dim">Workout details</summary><pre className="mt-2 whitespace-pre-wrap font-sans">{w.description}</pre></details>}

                    {released && (
                      <div className="mt-4 grid gap-3">
                        {slots(w).map((slot) => {
                          const s = reg.scores.find((x) => x.workoutId === w.id && x.memberSlot === slot);
                          const member = reg.members.find((m) => m.slot === slot);
                          const mayEdit = open && (isCaptain || mySlot === slot) && (!s || s.status === "SUBMITTED");
                          const appealOpen = s && (s.status === "PENALISED" || s.status === "REJECTED") && s.appealStatus === "NONE" && s.reviewedAt && s.reviewedAt.getTime() + e.appealWindowHours * 3600_000 > now.getTime();
                          return (
                            <div key={slot} className="border-t border-ink-600 pt-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="text-sm font-semibold">{slots(w).length > 1 ? member?.name ?? `Athlete ${slot + 1}` : "Score"}</div>
                                {s ? (
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono">{scoreText(s, w)}</span>
                                    {s.tiebreakSecs != null && <span className="font-mono text-xs text-chalk-dim">TB {formatTime(s.tiebreakSecs)}</span>}
                                    <Chip tone={statusTone[s.status]}>{statusLabel[s.status]}{s.status === "PENALISED" ? ` −${Math.round(s.penaltyPct * 100)}%` : ""}</Chip>
                                    {s.late && <Chip>Late</Chip>}
                                    {s.appealStatus !== "NONE" && <Chip tone={s.appealStatus === "UPHELD" ? "ok" : "neutral"}>Appeal {s.appealStatus.toLowerCase()}</Chip>}
                                  </div>
                                ) : <span className="text-xs text-chalk-mute">No score yet</span>}
                              </div>
                              {s?.judgeNote && <div className="mt-2 border-l-2 border-bad/60 pl-3 text-sm text-chalk/80"><span className="eyebrow">Judge: </span>{s.judgeNote}</div>}
                              {s?.videoUrl && <a href={s.videoUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs accent underline">Video submitted ↗</a>}

                              {mayEdit && <ScoreForm w={w} regId={reg.id} slot={slot} s={s} />}

                              {appealOpen && (
                                <form action={appealScore} className="mt-3 flex flex-wrap gap-2">
                                  <input type="hidden" name="registrationId" value={reg.id} /><input type="hidden" name="scoreId" value={s!.id} />
                                  <input name="appealNote" required minLength={10} placeholder="Why should this be reviewed? Include video timestamps." className="input flex-1" />
                                  <button className="btn-ghost btn-sm">Appeal</button>
                                </form>
                              )}
                            </div>
                          );
                        })}
                        {past && !unlocks[w.id] && e.kind === "ONLINE_QUALIFIER" && isCaptain && reg.status === "CONFIRMED" && reg.scores.filter((x) => x.workoutId === w.id).every((x) => x.status === "SUBMITTED") && (
                          <form action={payLateFee} className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-600 pt-3 text-xs text-chalk-dim">
                            <span>Missed the deadline or need to fix a score? Agree it with {e.org.contactEmail} first — there's a {money(e.lateFeePence)} admin fee.</span>
                            <input type="hidden" name="registrationId" value={reg.id} /><input type="hidden" name="workoutId" value={w.id} />
                            <button className="btn-ghost btn-sm">Pay {money(e.lateFeePence)} fee</button>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Team */}
        {reg.division.teamSize > 1 && (
          <>
            <SectionTitle>Team</SectionTitle>
            {isCaptain && editable && (
              <form action={renameTeam} className="mb-3 flex max-w-md gap-2">
                <input type="hidden" name="registrationId" value={reg.id} />
                <input name="teamName" defaultValue={reg.teamName ?? ""} className="input" />
                <button className="btn-ghost btn-sm">Rename</button>
              </form>
            )}
            <div className="grid gap-2">
              {reg.members.map((m) => (
                <div key={m.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <div className="font-semibold">{m.name} {m.slot === 0 && <span className="font-mono text-[10px] text-chalk-dim">CAPTAIN</span>}</div>
                    <div className="text-xs text-chalk-dim">{m.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Chip tone={m.accepted ? "ok" : "warn"}>{m.accepted ? "Joined" : "Invite sent"}</Chip>
                    {isCaptain && editable && m.slot > 0 && (
                      <details className="relative">
                        <summary className="btn-ghost btn-sm cursor-pointer list-none">Swap</summary>
                        <form action={updateTeammate} className="card absolute right-0 z-10 mt-2 grid w-72 gap-2 p-3">
                          <input type="hidden" name="registrationId" value={reg.id} /><input type="hidden" name="slot" value={m.slot} />
                          <input name="name" placeholder="New teammate name" required className="input" />
                          <input name="email" type="email" placeholder="Email" required className="input" />
                          <button className="btn-primary btn-sm">Replace & send invite</button>
                        </form>
                      </details>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {e.editLockAt && <p className="mt-2 text-xs text-chalk-mute">Team changes allowed until {fmtDateTime(e.editLockAt)}.</p>}
          </>
        )}

        {/* Payments */}
        {isCaptain && paid.length > 0 && (
          <>
            <SectionTitle>Payments</SectionTitle>
            <table className="table-th">
              <thead><tr><th>Date</th><th>Item</th><th className="text-right">Amount</th></tr></thead>
              <tbody>
                {paid.map((p) => (
                  <tr key={p.id}><td>{fmtDateTime(p.createdAt)}</td><td>{p.kind === "LATE_FEE" ? "Late submission fee" : p.kind === "INSTALMENT" ? "Instalment" : "Registration"}{p.demo ? " (demo)" : ""}</td><td className="text-right font-mono">{money(p.amountPence)}</td></tr>
                ))}
              </tbody>
            </table>
            {reg.plan === "INSTALMENTS" && reg.division.instalmentCount && <p className="mt-2 text-xs text-chalk-dim">Instalments paid: {reg.instalmentsPaid} of {reg.division.instalmentCount}. Remaining payments are taken monthly from the card you used.</p>}
          </>
        )}

        {/* Withdraw */}
        {isCaptain && (reg.status === "CONFIRMED" || reg.status === "PENDING_PAYMENT") && e.endsAt > now && (
          <details className="mt-12 border border-bad/30 p-4">
            <summary className="cursor-pointer text-xs font-bold uppercase tracking-[.12em] text-bad">Withdraw from this event</summary>
            <p className="mt-2 text-sm text-chalk-dim">{e.refundPolicy}</p>
            <form action={withdraw} className="mt-3 flex gap-2">
              <input type="hidden" name="registrationId" value={reg.id} />
              <input name="confirm" placeholder="Type WITHDRAW" className="input max-w-xs" />
              <button className="btn-danger btn-sm">Withdraw</button>
            </form>
          </details>
        )}
      </div>
    </Container>
  );
}

function ScoreForm({ w, regId, slot, s }: { w: Workout; regId: string; slot: number; s?: Score }) {
  const isTime = w.scoreType === "TIME" || w.scoreType === "TIME_CAP_REPS";
  return (
    <form action={submitScore} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_2fr_auto]">
      <input type="hidden" name="registrationId" value={regId} />
      <input type="hidden" name="workoutId" value={w.id} />
      <input type="hidden" name="slot" value={slot} />
      {isTime ? (
        <input name="time" placeholder="Time (mm:ss)" defaultValue={s?.timeSecs != null ? formatTime(s.timeSecs) : ""} className="input" />
      ) : (
        <input name="value" type="number" step="any" placeholder={{ REPS: "Reps", LOAD: "Kg", DISTANCE: "Metres", CALORIES: "Calories", POINTS: "Points" }[w.scoreType as "REPS"]} defaultValue={s?.value ?? ""} required className="input" />
      )}
      {w.scoreType === "TIME_CAP_REPS" ? (
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1 text-xs text-chalk-dim"><input type="checkbox" name="capped" defaultChecked={s?.capped} /> Capped</label>
          <input name="repsShort" type="number" min={0} placeholder="Reps short" defaultValue={s?.repsShort ?? ""} className="input" />
        </div>
      ) : w.hasTiebreak ? (
        <input name="tiebreak" placeholder="Tiebreak (mm:ss)" defaultValue={s?.tiebreakSecs != null ? formatTime(s.tiebreakSecs) : ""} className="input" />
      ) : <span className="hidden sm:block" />}
      <input name="videoUrl" type="url" placeholder={w.requiresVideo ? "Video link (required)" : "Video link (optional)"} required={w.requiresVideo} defaultValue={s?.videoUrl ?? ""} className="input" />
      {w.scoreType === "TIME_CAP_REPS" && w.hasTiebreak && <input name="tiebreak" placeholder="Tiebreak (mm:ss)" defaultValue={s?.tiebreakSecs != null ? formatTime(s.tiebreakSecs) : ""} className="input sm:col-span-2" />}
      <button className="btn-primary btn-sm">{s ? "Update" : "Submit"}</button>
    </form>
  );
}
