import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "../db";
import { aiEnabled, scorecardFromAI } from "./ai";
import { parseWithRules } from "./rules";

export { aiEnabled, scorecardModel } from "./ai";

/**
 * Build (or rebuild) a workout's judge scorecard from its description.
 * Uses Claude when ANTHROPIC_API_KEY is set; otherwise (or on failure) the rule-based parser.
 * Also fills in the workout's total reps for capped scoring if the organiser left it blank.
 */
export async function generateScorecard(workoutId: string) {
  const w = await db.query.workouts.findFirst({ where: eq(schema.workouts.id, workoutId), with: { event: { with: { divisions: true } } } });
  if (!w) return;
  if (w.scorecardSource === "manual" && w.scorecardStatus === "READY") return; // organiser's edits win until they regenerate

  await db.update(schema.workouts).set({ scorecardStatus: "PENDING", scorecardError: null }).where(eq(schema.workouts.id, w.id));
  const divIds = w.divisionIds?.split(",").filter(Boolean) ?? [];
  const divs = w.event.divisions.filter((d) => !divIds.length || divIds.includes(d.id));
  const input = {
    eventName: w.event.name, name: w.name, description: w.description, scoreType: w.scoreType, timeCapSecs: w.timeCapSecs,
    hasTiebreak: w.hasTiebreak, teamSize: Math.max(1, ...divs.map((d) => d.teamSize)), divisions: divs.map((d) => d.name),
  };

  let scorecard, source: string, error: string | null = null;
  if (aiEnabled()) {
    try {
      const r = await scorecardFromAI(input);
      scorecard = r.scorecard; source = r.model;
    } catch (e) {
      error = `AI unavailable, used the built-in reader instead: ${(e as Error).message}`.slice(0, 500);
      scorecard = parseWithRules(w); source = "rules";
    }
  } else {
    scorecard = parseWithRules(w); source = "rules";
  }

  await db.update(schema.workouts).set({
    scorecard, scorecardSource: source, scorecardStatus: "READY", scorecardError: error, scorecardUpdatedAt: new Date(),
    ...(w.scoreType === "TIME_CAP_REPS" && !w.totalReps && scorecard.totalReps ? { totalReps: scorecard.totalReps } : {}),
    ...(!w.timeCapSecs && scorecard.timeCapSecs && w.scoreType === "TIME_CAP_REPS" ? { timeCapSecs: scorecard.timeCapSecs } : {}),
  }).where(eq(schema.workouts.id, w.id));
}
