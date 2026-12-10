import { notFound } from "next/navigation";
import { getEventBySlug } from "@/lib/queries";
import { RichText } from "@/components/rich-text";
import { Chip, Empty } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { scoreTypeLabel, formatTime } from "@/lib/scoring";
import { workoutIsReleased } from "@/lib/leaderboard";
import { currentUser, canAdminOrg } from "@/lib/auth";

export default async function Workouts({ params }: { params: Promise<{ slug: string }> }) {
  const e = await getEventBySlug((await params).slug);
  if (!e) notFound();
  const user = await currentUser();
  const admin = !!user && (await canAdminOrg(user, e.orgId));
  const now = new Date();
  if (!e.workouts.length) return <Empty>Workouts will be announced soon.</Empty>;
  return (
    <div className="grid gap-4">
      {e.workouts.map((w, i) => {
        const released = workoutIsReleased(w, now);
        const divNames = w.divisionIds ? e.divisions.filter((d) => w.divisionIds!.split(",").includes(d.id)).map((d) => d.name) : [];
        return (
          <article key={w.id} className="card grid gap-6 p-6 md:grid-cols-[220px_1fr]">
            <div>
              <div className="font-mono text-xs text-chalk-dim">Workout {i + 1}</div>
              <h3 className="h-display mt-1 text-3xl">{w.name}</h3>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {w.requiresVideo && <Chip tone="accent">Video required</Chip>}
                {w.teamScoring === "SUM_INDIVIDUAL" && <Chip>Team total</Chip>}
                {w.weight !== 1 && <Chip>{w.weight}× points</Chip>}
              </div>
              {(w.releaseAt || w.deadlineAt) && (
                <dl className="mt-4 space-y-1 text-xs">
                  {w.releaseAt && <div><dt className="eyebrow inline">Release </dt><dd className="inline">{fmtDateTime(w.releaseAt)}</dd></div>}
                  {w.deadlineAt && <div><dt className="eyebrow inline">Deadline </dt><dd className="inline">{fmtDateTime(w.deadlineAt)}</dd></div>}
                </dl>
              )}
            </div>
            <div>
              {released || admin ? (
                <>
                  {!released && <div className="mb-3"><Chip tone="warn">Not yet released — organiser preview</Chip></div>}
                  <div className="eyebrow mb-2">Scoring: {scoreTypeLabel(w.scoreType)}{w.timeCapSecs ? ` · ${formatTime(w.timeCapSecs)} cap` : ""}{w.hasTiebreak ? " · tiebreak recorded" : ""}</div>
                  <RichText text={w.description} />
                  {divNames.length > 0 && <div className="mt-3 text-xs text-chalk-dim">Divisions: {divNames.join(", ")}</div>}
                </>
              ) : (
                <div className="flex h-full items-center border border-dashed border-ink-500 p-6 text-sm text-chalk-dim">Released {fmtDateTime(w.releaseAt)}</div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
