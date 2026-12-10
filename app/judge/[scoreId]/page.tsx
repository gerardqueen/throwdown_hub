import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser, canJudgeOrg } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Container, Chip, Notice } from "@/components/ui";
import { RichText } from "@/components/rich-text";
import { formatTime, scoreTypeLabel } from "@/lib/scoring";
import { fmtDateTime } from "@/lib/format";
import { resolveAppeal, reviewScore } from "@/app/actions/judge";

function embed(url: string | null) {
  if (!url) return null;
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const vm = url.match(/vimeo\.com\/(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  const gd = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  if (gd) return `https://drive.google.com/file/d/${gd[1]}/preview`;
  return null;
}

export default async function ReviewScore({ params, searchParams }: { params: Promise<{ scoreId: string }>; searchParams: Promise<{ next?: string; error?: string }> }) {
  const { scoreId } = await params;
  const sp = await searchParams;
  const user = await requireUser("/judge");
  const s = await db.query.scores.findFirst({ where: eq(schema.scores.id, scoreId), with: { workout: true, registration: { with: { event: true, division: true, captain: true, members: true } } } });
  if (!s) notFound();
  if (!(await canJudgeOrg(user, s.registration.event.orgId))) redirect("/judge");
  const r = s.registration;
  const who = r.members.find((m) => m.slot === s.memberSlot)?.name ?? `${r.captain.firstName} ${r.captain.lastName}`;
  const src = embed(s.videoUrl);
  const disp = s.capped ? `CAP +${s.repsShort}` : s.timeSecs != null ? formatTime(s.timeSecs) : String(s.value);

  return (
    <Container className="py-8">
      <Link href="/judge" className="font-mono text-xs uppercase tracking-[.14em] text-chalk-dim hover:text-chalk">← Queue</Link>
      <div className="mt-4 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div>
          {src ? (
            <div className="aspect-video w-full border border-ink-600 bg-black"><iframe src={src} className="h-full w-full" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen /></div>
          ) : (
            <div className="grid aspect-video place-items-center border border-dashed border-ink-500 text-sm text-chalk-dim">
              {s.videoUrl ? <a href={s.videoUrl} target="_blank" rel="noreferrer" className="btn-primary">Open video in new tab ↗</a> : "No video submitted"}
            </div>
          )}
          {s.videoUrl && <a href={s.videoUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block break-all text-xs text-chalk-dim underline">{s.videoUrl}</a>}
          <div className="mt-6">
            <div className="eyebrow mb-2">{s.workout.name} · {scoreTypeLabel(s.workout.scoreType)}</div>
            <RichText text={s.workout.description} />
          </div>
        </div>
        <aside className="space-y-4">
          <div className="card p-5">
            <div className="eyebrow">{r.event.name}</div>
            <div className="h-display mt-1 text-3xl">{who}</div>
            <div className="text-sm text-chalk-dim">{r.teamName ? `${r.teamName} · ` : ""}{r.division.name}</div>
            <div className="mt-4 flex items-end justify-between border-t border-ink-600 pt-4">
              <div><div className="eyebrow">Claimed score</div><div className="font-mono text-3xl">{disp}</div>{s.tiebreakSecs != null && <div className="font-mono text-xs text-chalk-dim">Tiebreak {formatTime(s.tiebreakSecs)}</div>}</div>
              <div className="text-right text-xs text-chalk-dim">{fmtDateTime(s.submittedAt)}{s.late && <div><Chip tone="warn">Late</Chip></div>}</div>
            </div>
            {s.note && <p className="mt-3 text-sm text-chalk/80">Athlete note: {s.note}</p>}
          </div>
          {sp.error && <Notice tone="bad">{sp.error}</Notice>}

          {s.appealStatus === "OPEN" ? (
            <form action={resolveAppeal} className="card space-y-3 p-5">
              <input type="hidden" name="scoreId" value={s.id} />
              <div className="eyebrow">Appeal</div>
              <p className="text-sm">Original decision: <b>{s.status.toLowerCase()}</b>{s.status === "PENALISED" ? ` (−${Math.round(s.penaltyPct * 100)}%)` : ""} — {s.judgeNote}</p>
              <p className="border-l-2 border-warn pl-3 text-sm text-chalk/80">{s.appealNote}</p>
              <textarea name="judgeNote" placeholder="Response to athlete (optional)" className="input h-20" />
              <div className="flex gap-2"><button name="decision" value="uphold" className="btn-primary btn-sm flex-1">Uphold — remove penalty</button><button name="decision" value="dismiss" className="btn-ghost btn-sm flex-1">Dismiss</button></div>
            </form>
          ) : (
            <form action={reviewScore} className="card space-y-3 p-5">
              <input type="hidden" name="scoreId" value={s.id} />
              <input type="hidden" name="next" value={sp.next ?? "/judge"} />
              <div className="eyebrow">Decision</div>
              {s.status !== "SUBMITTED" && <Notice>Already reviewed: {s.status.toLowerCase()}. Submitting changes the decision.</Notice>}
              <button name="decision" value="approve" className="btn w-full bg-ok text-ink">Approve</button>
              <div className="border-t border-ink-600 pt-3">
                <label className="label">Penalty % (no-reps, standards)</label>
                <div className="flex gap-2"><input name="penaltyPct" type="number" min={1} max={100} step={1} placeholder="e.g. 5" className="input w-24" /><input name="judgeNote" placeholder="Reason, with timestamps" className="input" /></div>
                <div className="mt-2 flex gap-2"><button name="decision" value="penalise" className="btn-ghost btn-sm flex-1">Penalise</button><button name="decision" value="reject" className="btn-danger btn-sm flex-1">Reject score</button></div>
              </div>
            </form>
          )}
        </aside>
      </div>
    </Container>
  );
}
