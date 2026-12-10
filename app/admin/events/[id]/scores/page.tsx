import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { requireEventAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Flash } from "@/components/flash";
import { Chip, Empty } from "@/components/ui";
import { formatTime, scoreTypeLabel } from "@/lib/scoring";
import { workoutAppliesTo } from "@/lib/leaderboard";
import { saveFloorScores } from "@/app/actions/admin";

export default async function ScoresAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; w?: string; d?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { event } = await requireEventAdmin(id);
  const ws = await db.query.workouts.findMany({ where: eq(schema.workouts.eventId, id), orderBy: (w, { asc }) => [asc(w.sort)] });
  const divs = await db.query.divisions.findMany({ where: eq(schema.divisions.eventId, id), orderBy: (d, { asc }) => [asc(d.sort)] });
  if (!ws.length || !divs.length) return <Empty>Add divisions and workouts first.</Empty>;
  const w = ws.find((x) => x.id === sp.w) ?? ws[0];
  const applicable = divs.filter((d) => workoutAppliesTo(w, d.id));
  const div = applicable.find((d) => d.id === sp.d) ?? applicable[0];
  if (!div) return <Empty>This workout isn't assigned to any division.</Empty>;

  const regs = await db.query.registrations.findMany({
    where: and(eq(schema.registrations.eventId, id), eq(schema.registrations.divisionId, div.id), inArray(schema.registrations.status, ["CONFIRMED"])),
    with: { captain: true, members: true, heatSlots: { with: { heat: true } } },
  });
  const scores = regs.length ? await db.query.scores.findMany({ where: and(eq(schema.scores.workoutId, w.id), inArray(schema.scores.registrationId, regs.map((r) => r.id))) }) : [];
  const perMember = w.teamScoring === "SUM_INDIVIDUAL" && div.teamSize > 1;
  const isTime = w.scoreType === "TIME" || w.scoreType === "TIME_CAP_REPS";
  // order by heat/lane if heats exist, else by bib/name
  const laneOf = (r: (typeof regs)[number]) => { const s = r.heatSlots.find((h) => h.heat.workoutId === w.id) ?? r.heatSlots[0]; return s ? s.heat.startsAt.getTime() * 100 + s.lane : Number.MAX_SAFE_INTEGER; };
  regs.sort((a, b) => laneOf(a) - laneOf(b) || (a.bib ?? 9999) - (b.bib ?? 9999) || (a.teamName ?? a.captain.lastName).localeCompare(b.teamName ?? b.captain.lastName));

  return (
    <div>
      <Flash msg={sp.msg} />
      <div className="mb-4 flex flex-wrap gap-1.5">
        {ws.map((x) => <Link key={x.id} href={`?w=${x.id}&d=${div.id}`} className={`chip py-1.5 ${x.id === w.id ? "border-accent text-chalk" : "border-ink-500 text-chalk-dim"}`}>{x.name}</Link>)}
      </div>
      <div className="mb-6 flex flex-wrap gap-1.5">
        {applicable.map((d) => <Link key={d.id} href={`?w=${w.id}&d=${d.id}`} className={`chip ${d.id === div.id ? "border-chalk text-chalk" : "border-ink-500 text-chalk-dim"}`}>{d.name}</Link>)}
      </div>
      <p className="mb-4 text-sm text-chalk-dim">{scoreTypeLabel(w.scoreType)}{w.timeCapSecs ? ` · cap ${formatTime(w.timeCapSecs)}` : ""}. Scores entered here are approved immediately and go straight to the live leaderboard. {event.kind === "ONLINE_QUALIFIER" && "Athlete-submitted video scores are reviewed in Judging."}</p>

      {regs.length === 0 ? <Empty>No confirmed entries in {div.name}.</Empty> : (
        <form action={saveFloorScores}>
          <input type="hidden" name="eventId" value={id} /><input type="hidden" name="workoutId" value={w.id} /><input type="hidden" name="divisionId" value={div.id} />
          <table className="table-th">
            <thead><tr><th>Heat / lane</th><th>Athlete / team</th><th>{isTime ? "Time (mm:ss)" : { REPS: "Reps", LOAD: "Kg", DISTANCE: "Metres", CALORIES: "Calories", POINTS: "Points" }[w.scoreType as "REPS"]}</th>{w.scoreType === "TIME_CAP_REPS" && <th>Capped · reps short</th>}{w.hasTiebreak && <th>Tiebreak</th>}<th>Status</th></tr></thead>
            <tbody>
              {regs.flatMap((r) => (perMember ? r.members.map((m) => ({ r, slot: m.slot, label: m.name })) : [{ r, slot: 0, label: r.teamName ?? `${r.captain.firstName} ${r.captain.lastName}` }])).map(({ r, slot, label }) => {
                const key = `${r.id}:${slot}`;
                const s = scores.find((x) => x.registrationId === r.id && x.memberSlot === slot);
                const hs = r.heatSlots.find((h) => h.heat.workoutId === w.id) ?? r.heatSlots[0];
                const mainVal = s ? (isTime ? (s.timeSecs != null ? formatTime(s.timeSecs) : "") : s.value ?? "") : "";
                return (
                  <tr key={key}>
                    <td className="font-mono text-xs text-chalk-dim">{hs ? `${hs.heat.name.replace(/^.*— /, "")} · L${hs.lane}` : r.bib ? `#${r.bib}` : ""}</td>
                    <td><input type="hidden" name="key" value={key} /><div className="font-semibold">{label}</div>{perMember && <div className="text-xs text-chalk-dim">{r.teamName}</div>}</td>
                    <td><input name={`main_${key}`} defaultValue={String(mainVal)} className="input w-32 font-mono" /></td>
                    {w.scoreType === "TIME_CAP_REPS" && <td><div className="flex items-center gap-2"><input type="checkbox" name={`capped_${key}`} defaultChecked={s?.capped} /><input name={`reps_${key}`} defaultValue={s?.repsShort ?? ""} className="input w-20 font-mono" placeholder="+reps" /></div></td>}
                    {w.hasTiebreak && <td><input name={`tb_${key}`} defaultValue={s?.tiebreakSecs != null ? formatTime(s.tiebreakSecs) : ""} className="input w-24 font-mono" /></td>}
                    <td>{s ? <><Chip tone={s.status === "APPROVED" ? "ok" : s.status === "SUBMITTED" ? "warn" : "bad"}>{s.status.toLowerCase()}</Chip><label className="ml-2 text-[11px] text-chalk-mute"><input type="checkbox" name={`clear_${key}`} /> clear</label></> : <span className="text-xs text-chalk-mute">—</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="sticky bottom-0 mt-4 flex items-center gap-3 border-t border-ink-600 bg-ink/95 py-3"><button className="btn-primary">Save scores</button><Link href={`/events/${event.slug}/leaderboard?d=${div.id}`} className="btn-ghost btn-sm">Leaderboard ↗</Link></div>
        </form>
      )}
    </div>
  );
}
