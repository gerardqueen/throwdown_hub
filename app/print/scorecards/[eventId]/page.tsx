import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { requireEventAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { ScorecardSheet, type SheetEntry } from "@/components/scorecard-sheet";
import { PrintButton } from "@/components/print-button";
import { fmtTimeOfDay } from "@/lib/format";
import { workoutAppliesTo } from "@/lib/leaderboard";

export const metadata = { title: "Scorecards" };

// /print/scorecards/<eventId>?w=<workoutId>&d=<divisionId>&heat=<heatId>&blank=<n>
export default async function PrintScorecards({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ w?: string; d?: string; heat?: string; blank?: string }> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const { event } = await requireEventAdmin(eventId);
  const full = await db.query.events.findFirst({ where: eq(schema.events.id, eventId), with: { series: true, divisions: { orderBy: (d, { asc }) => [asc(d.sort)] }, workouts: { orderBy: (w, { asc }) => [asc(w.sort)] } } });
  const workout = full!.workouts.find((w) => w.id === sp.w) ?? full!.workouts[0];
  if (!workout) return <Toolbar eventId={eventId} msg="This event has no workouts yet." />;
  if (!workout.scorecard) return <Toolbar eventId={eventId} msg={`No scorecard yet for ${workout.name} — open Workouts and click "Build scorecard".`} />;

  const logo = event.logoUrl || full!.series?.logoUrl || null;
  const accent = full!.series?.accent ?? "#2F91F5";
  const divisions = full!.divisions.filter((d) => workoutAppliesTo(workout, d.id) && (!sp.d || d.id === sp.d));
  const entries: SheetEntry[] = [];
  const perMember = workout.teamScoring === "SUM_INDIVIDUAL";

  // 1) Heats (in-person): one card per lane in heat order
  const heats = await db.query.heats.findMany({
    where: and(eq(schema.heats.eventId, eventId), sp.heat ? eq(schema.heats.id, sp.heat) : undefined),
    with: { division: true, slots: { with: { registration: { with: { captain: true, members: true, division: true } } } } },
    orderBy: [asc(schema.heats.startsAt)],
  });
  const relevantHeats = heats.filter((h) => (!h.workoutId || h.workoutId === workout.id) && (!sp.d || h.divisionId === sp.d));
  if (sp.blank == null && relevantHeats.length) {
    for (const h of relevantHeats) for (const s of h.slots.sort((a, b) => a.lane - b.lane)) {
      const r = s.registration;
      const base = { name: r.teamName ?? `${r.captain.firstName} ${r.captain.lastName}`, members: r.members.sort((a, b) => a.slot - b.slot).map((m) => m.name), division: r.division.name, heat: h.name, heatTime: fmtTimeOfDay(h.startsAt), lane: s.lane, bib: r.bib };
      if (perMember && r.members.length > 1) r.members.forEach((m) => entries.push({ ...base, athlete: m.name }));
      else entries.push(base);
    }
  } else if (sp.blank == null) {
    // 2) No heats: one card per confirmed entry in the selected division(s)
    const regs = divisions.length ? await db.query.registrations.findMany({
      where: and(eq(schema.registrations.eventId, eventId), eq(schema.registrations.status, "CONFIRMED"), inArray(schema.registrations.divisionId, divisions.map((d) => d.id))),
      with: { captain: true, members: true, division: true },
    }) : [];
    regs.sort((a, b) => a.division.sort - b.division.sort || (a.bib ?? 9999) - (b.bib ?? 9999) || (a.teamName ?? a.captain.lastName).localeCompare(b.teamName ?? b.captain.lastName));
    for (const r of regs) {
      const base = { name: r.teamName ?? `${r.captain.firstName} ${r.captain.lastName}`, members: r.members.sort((a, b) => a.slot - b.slot).map((m) => m.name), division: r.division.name, bib: r.bib };
      if (perMember && r.members.length > 1) r.members.forEach((m) => entries.push({ ...base, athlete: m.name }));
      else entries.push(base);
    }
  }
  // 3) Blank cards (always available; default when there's nobody to print for)
  const blanks = sp.blank != null ? Math.min(50, Math.max(1, Number(sp.blank) || 1)) : entries.length ? 0 : 2;
  for (let i = 0; i < blanks; i++) entries.push({ division: divisions.length === 1 ? divisions[0].name : null });

  const q = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ w: workout.id, d: sp.d, heat: sp.heat, blank: sp.blank, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `?${p.toString()}`;
  };

  return (
    <div className="bg-ink-700 pb-10 print:bg-white print:pb-0">
      <div className="sticky top-16 z-30 border-b border-ink-600 bg-ink/95 px-5 py-3 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 text-sm">
          <Link href={`/admin/events/${eventId}/workouts`} className="btn-ghost btn-sm">← Workouts</Link>
          <select className="input w-auto" defaultValue={workout.id} form="sc-filter" name="w">{full!.workouts.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
          <select className="input w-auto" defaultValue={sp.d ?? ""} form="sc-filter" name="d"><option value="">All divisions</option>{full!.divisions.filter((d) => workoutAppliesTo(workout, d.id)).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          {relevantHeats.length > 0 && <select className="input w-auto" defaultValue={sp.heat ?? ""} form="sc-filter" name="heat"><option value="">All heats</option>{relevantHeats.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select>}
          <form id="sc-filter"><button className="btn-ghost btn-sm">Show</button></form>
          <Link href={q({ blank: "10", heat: undefined })} className="btn-ghost btn-sm">10 blank cards</Link>
          <span className="ml-auto font-mono text-xs text-chalk-dim">{entries.length} card{entries.length === 1 ? "" : "s"} · {workout.scorecardSource === "rules" ? "built-in reader" : workout.scorecardSource === "manual" ? "edited by organiser" : workout.scorecardSource}</span>
          <PrintButton />
        </div>
      </div>
      <div className="space-y-8 pt-8 print:space-y-0 print:pt-0">
        {entries.map((e, i) => <ScorecardSheet key={i} sc={workout.scorecard!} eventName={event.name} logoUrl={logo} entry={e} accent={accent} />)}
      </div>
    </div>
  );
}

function Toolbar({ eventId, msg }: { eventId: string; msg: string }) {
  return (
    <div className="mx-auto max-w-3xl px-5 py-16 text-center">
      <p className="text-chalk-dim">{msg}</p>
      <Link href={`/admin/events/${eventId}/workouts`} className="btn-primary mt-6">Go to workouts</Link>
    </div>
  );
}
