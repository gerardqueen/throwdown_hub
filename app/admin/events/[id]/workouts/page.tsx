import { eq } from "drizzle-orm";
import { requireEventAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Flash } from "@/components/flash";
import { Field } from "@/components/ui";
import { saveWorkout } from "@/app/actions/admin";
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
      {ws.map((w) => <WorkoutForm key={w.id} w={w} eventId={id} divisions={divs} online={online} />)}
      <WorkoutForm eventId={id} divisions={divs} online={online} />
    </div>
  );
}
