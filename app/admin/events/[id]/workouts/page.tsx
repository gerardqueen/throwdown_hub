import { eq } from "drizzle-orm";
import { requireEventAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Flash } from "@/components/flash";
import { Field } from "@/components/ui";
import Link from "next/link";
import { rebuildScorecard, saveScorecardEdits, saveWorkout } from "@/app/actions/admin";
import { Chip } from "@/components/ui";
import { ScorecardSheet } from "@/components/scorecard-sheet";
import { scorecardToText } from "@/lib/scorecard/rules";
import { aiEnabled, scorecardModel } from "@/lib/scorecard";

export const maxDuration = 60; // scorecard rebuilds call the AI model
import { toLocalInput } from "@/lib/format";
import { formatTime } from "@/lib/scoring";

type W = typeof schema.workouts.$inferSelect;
const TYPES = [["TIME", "For time"], ["TIME_CAP_REPS", "For time, capped (reps short)"], ["REPS", "Reps / AMRAP"], ["LOAD", "Load (kg)"], ["DISTANCE", "Distance (m)"], ["CALORIES", "Calories"], ["POINTS", "Points"]];

function WorkoutForm({ w, eventId, divisions, online }: { w?: W; eventId: string; divisions: { id: string; name: string }[]; online: boolean }) {
  const sel = w?.divisionIds?.split(",") ?? [];
  return (
    <form action={saveWorkout} className={`card space-y-3 p-4 ${w ? "" : "border-dashed"}`}>
      <input type="hidden" name="eventId" value={eventId} />
      {w && <input type="hidden" name="id" value={w.id} />}
      <div className="grid gap-3 md:grid-cols-4">
        <div className="md:col-span-2"><Field label="Name"><input name="name" defaultValue={w?.name} required className="input" /></Field></div>
        <Field label="Scoring"><select name="scoreType" defaultValue={w?.scoreType ?? "TIME"} className="input">{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="Team scoring"><select name="teamScoring" defaultValue={w?.teamScoring ?? (online ? "SUM_INDIVIDUAL" : "TEAM_SINGLE")} className="input"><option value="TEAM_SINGLE">One score per team</option><option value="SUM_INDIVIDUAL">Each athlete, summed</option></select></Field>
        <Field label="Time cap (mm:ss)"><input name="timeCap" defaultValue={w?.timeCapSecs ? formatTime(w.timeCapSecs) : ""} className="input" /></Field>
        <Field label="Total reps (capped)"><input name="totalReps" type="number" defaultValue={w?.totalReps ?? ""} className="input" /></Field>
        <Field label="Points weight"><input name="weight" type="number" step="0.5" defaultValue={w?.weight ?? 1} className="input" /></Field>
        <Field label="Order"><input name="sort" type="number" defaultValue={w?.sort ?? 0} className="input" /></Field>
        <Field label="Release (UK)"><input name="releaseAt" type="datetime-local" defaultValue={toLocalInput(w?.releaseAt)} className="input" /></Field>
        <Field label="Deadline (UK)"><input name="deadlineAt" type="datetime-local" defaultValue={toLocalInput(w?.deadlineAt)} className="input" /></Field>
        <div className="flex items-end gap-4 pb-2 text-sm md:col-span-2">
          <label className="flex items-center gap-2"><input type="checkbox" name="requiresVideo" defaultChecked={w?.requiresVideo ?? online} /> Video required</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="hasTiebreak" defaultChecked={w?.hasTiebreak} /> Tiebreak</label>
        </div>
      </div>
      <Field label="Workout & standards"><textarea name="description" defaultValue={w?.description ?? ""} rows={6} className="input font-mono text-xs" /></Field>
      <details>
        <summary className="cursor-pointer text-xs uppercase tracking-[.12em] text-chalk-dim">Divisions ({sel.length ? `${sel.length} selected` : "all"})</summary>
        <div className="mt-2 grid gap-1 text-sm sm:grid-cols-2 md:grid-cols-3">
          {divisions.map((d) => <label key={d.id} className="flex items-center gap-2"><input type="checkbox" name="divisionIds" value={d.id} defaultChecked={sel.includes(d.id)} /> {d.name}</label>)}
        </div>
        <p className="mt-1 text-xs text-chalk-mute">Leave all unticked to apply to every division.</p>
      </details>
      <div className="flex gap-2"><button className="btn-ghost btn-sm">{w ? "Save workout" : "Add workout"}</button>{w && <button name="delete" value="1" className="btn-danger btn-sm">Delete</button>}</div>
    </form>
  );
}

export default async function WorkoutsAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { event } = await requireEventAdmin(id);
  const ws = await db.query.workouts.findMany({ where: eq(schema.workouts.eventId, id), orderBy: (w, { asc }) => [asc(w.sort)] });
  const divs = await db.query.divisions.findMany({ where: eq(schema.divisions.eventId, id), orderBy: (d, { asc }) => [asc(d.sort)], columns: { id: true, name: true } });
  const online = event.kind === "ONLINE_QUALIFIER";
  return (
    <div className="space-y-4">
      <Flash msg={sp.msg} />
      {online && <p className="text-sm text-chalk-dim">Athletes see a workout from its release time and can submit until the deadline. Scores stay hidden from the public leaderboard until the deadline passes, then appear in the judging queue.</p>}
      <p className="text-sm text-chalk-dim">
        Judge scorecards are built automatically from each workout&apos;s description when you save it
        {aiEnabled() ? <> — read by <b>{scorecardModel()}</b>.</> : <> using the built-in reader (add an ANTHROPIC_API_KEY to have Claude read them).</>} Check the preview, fix anything in &ldquo;Edit scorecard&rdquo;, then print.
      </p>
      {ws.map((w) => (
        <div key={w.id} id={`w-${w.id}`} className="space-y-2">
          <WorkoutForm w={w} eventId={id} divisions={divs} online={online} />
          <ScorecardPanel w={w} eventId={id} eventName={event.name} />
        </div>
      ))}
      <WorkoutForm eventId={id} divisions={divs} online={online} />
    </div>
  );
}

function ScorecardPanel({ w, eventId, eventName }: { w: W; eventId: string; eventName: string }) {
  const sc = w.scorecard;
  const statusTone = w.scorecardStatus === "READY" ? "ok" : w.scorecardStatus === "PENDING" ? "warn" : w.scorecardStatus === "ERROR" ? "bad" : "neutral";
  return (
    <div className="ml-4 border-l-2 border-ink-500 pl-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="eyebrow">Judge scorecard</span>
        <Chip tone={statusTone}>{w.scorecardStatus === "PENDING" ? "Building…" : w.scorecardStatus === "READY" ? "Ready" : w.scorecardStatus === "ERROR" ? "Error" : "Not built"}</Chip>
        {w.scorecardSource && <span className="text-chalk-mute">{w.scorecardSource === "rules" ? "built-in reader" : w.scorecardSource === "manual" ? "edited by organiser" : w.scorecardSource}</span>}
        <form action={rebuildScorecard} className="ml-auto">
          <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="workoutId" value={w.id} />
          <button className="btn-ghost btn-sm" disabled={!w.description}>{sc ? "Rebuild from description" : "Build scorecard"}</button>
        </form>
        {sc && <Link href={`/print/scorecards/${eventId}?w=${w.id}`} className="btn-primary btn-sm">Print scorecards</Link>}
      </div>
      {w.scorecardError && <p className="mt-1 text-xs text-warn">{w.scorecardError}</p>}
      {sc && (
        <div className="mt-2 grid gap-4 lg:grid-cols-[320px_1fr]">
          <details className="group">
            <summary className="cursor-pointer text-xs uppercase tracking-[.12em] text-chalk-dim">Preview</summary>
            <div className="mt-2 h-[453px] w-[320px] overflow-hidden border border-ink-500 bg-white">
              <div className="origin-top-left scale-[0.4]"><ScorecardSheet sc={sc} eventName={eventName} /></div>
            </div>
          </details>
          <details>
            <summary className="cursor-pointer text-xs uppercase tracking-[.12em] text-chalk-dim">Edit scorecard</summary>
            <form action={saveScorecardEdits} className="mt-2 grid gap-2 md:grid-cols-2">
              <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="workoutId" value={w.id} />
              <Field label="Title"><input name="title" defaultValue={sc.title} className="input" /></Field>
              <Field label="Layout"><select name="format" defaultValue={sc.format} className="input">
                <option value="FOR_TIME">For time / chipper / course</option><option value="ROUNDS_FOR_TIME">Rounds for time</option><option value="AMRAP">AMRAP</option><option value="EMOM">EMOM</option><option value="MAX_LOAD">Max lift</option><option value="OTHER">Other</option>
              </select></Field>
              <div className="md:col-span-2"><Field label="Summary line"><input name="summary" defaultValue={sc.summary} className="input" /></Field></div>
              <div className="md:col-span-2"><Field label="Movements" hint="One per line: Movement | amount | reps/m/cal/sec/kg | load | note. Start a block with '# Name x3' for rounds."><textarea name="rows" rows={Math.min(16, 3 + sc.sections.reduce((a, x) => a + x.rows.length + 1, 0))} defaultValue={scorecardToText(sc)} className="input font-mono text-xs" /></Field></div>
              <Field label="What the judge records"><input name="scoreInstructions" defaultValue={sc.scoreInstructions} className="input" /></Field>
              <Field label="Tiebreak"><input name="tiebreak" defaultValue={sc.tiebreak ?? ""} className="input" /></Field>
              <Field label="Team note"><input name="teamNote" defaultValue={sc.teamNote ?? ""} className="input" /></Field>
              <Field label="Total reps (for CAP + scoring)"><input name="totalReps" type="number" defaultValue={sc.totalReps ?? ""} className="input" /></Field>
              <div className="md:col-span-2"><Field label="Division notes" hint="One per line — Division: note"><textarea name="divisionNotes" rows={2} defaultValue={sc.divisionNotes.map((d) => `${d.division}: ${d.note}`).join("\n")} className="input text-xs" /></Field></div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="recordSplits" defaultChecked={sc.recordSplits} /> Record split times</label>
              <div><button className="btn-ghost btn-sm">Save scorecard</button></div>
            </form>
          </details>
        </div>
      )}
    </div>
  );
}
