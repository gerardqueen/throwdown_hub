import "server-only";
import { SCORECARD_JSON_SCHEMA, computeTotalReps, type Scorecard } from "./types";

// Default: Claude Opus 5.5. Override with SCORECARD_MODEL (e.g. "claude-fable-5-2").
export const scorecardModel = () => process.env.SCORECARD_MODEL || "claude-opus-5-5";
export const aiEnabled = () => !!process.env.ANTHROPIC_API_KEY;

const SYSTEM = `You turn functional fitness competition workouts into judge scorecards.
You are given a workout as written by the event organiser. Call save_scorecard exactly once.

Rules:
- Use only what the workout says. Never invent movements, reps, loads or time caps. If something is unclear, put the original wording in a row's "note".
- One row per movement, in the order performed. "label" is the movement name only, title case, no numbers.
- "amount" is per round. Use unit "m" for distances, "cal" for calories, "reps" for reps, "sec" for holds.
- Loads go in "load" exactly as written (e.g. "9/6 kg"). Division-specific loads or movement swaps go in divisionNotes.
- Repeated blocks (e.g. "3 rounds of") become a section with repeat = 3. Buy-ins and cash-outs are their own sections with repeat = 1.
- Pairs/teams: describe how work is shared in teamNote if stated.
- totalReps = reps + calories across the whole workout (sections × repeats), excluding metres and seconds; null for AMRAP, EMOM and max-load workouts.
- recordSplits = true for chippers, hybrid courses and anything with several long stations.
- scoreInstructions tells the judge exactly what to write down, including what happens at the cap.`;

export async function scorecardFromAI(w: {
  eventName: string; name: string; description: string | null; scoreType: string; timeCapSecs: number | null;
  hasTiebreak: boolean; teamSize: number; divisions: string[];
}): Promise<{ scorecard: Scorecard; model: string }> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY is not set");
  const model = scorecardModel();
  const prompt = [
    `Event: ${w.eventName}`,
    `Workout name: ${w.name}`,
    `Scoring set by organiser: ${w.scoreType}${w.timeCapSecs ? `, time cap ${Math.floor(w.timeCapSecs / 60)}:${String(w.timeCapSecs % 60).padStart(2, "0")}` : ""}${w.hasTiebreak ? ", tiebreak recorded" : ""}`,
    `Team size: ${w.teamSize === 1 ? "individual" : `${w.teamSize} athletes`}`,
    `Divisions: ${w.divisions.join(", ") || "all"}`,
    "",
    "Workout as written:",
    w.description?.trim() || "(no description)",
  ].join("\n");

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model,
      max_tokens: 4000,
      system: SYSTEM,
      tools: [{ name: "save_scorecard", description: "Save the judge scorecard for this workout.", input_schema: SCORECARD_JSON_SCHEMA }],
      tool_choice: { type: "tool", name: "save_scorecard" },
      messages: [{ role: "user", content: prompt }],
    }),
    signal: AbortSignal.timeout(55_000),
  });
  if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { content: { type: string; input?: unknown }[] };
  const block = data.content.find((c) => c.type === "tool_use");
  if (!block?.input) throw new Error("The model did not return a scorecard");
  return { scorecard: normalise(block.input as Scorecard), model };
}

/** Defensive clean-up so a slightly-off response still renders. */
export function normalise(sc: Scorecard): Scorecard {
  const sections = (sc.sections ?? []).map((s) => ({
    name: s.name ?? null,
    repeat: Math.max(1, Math.round(Number(s.repeat) || 1)),
    rows: (s.rows ?? []).filter((r) => r && r.label).map((r) => ({
      label: String(r.label), amount: r.amount == null || Number.isNaN(Number(r.amount)) ? null : Number(r.amount),
      unit: (["reps", "m", "cal", "kg", "sec", "other"].includes(r.unit) ? r.unit : "other") as Scorecard["sections"][number]["rows"][number]["unit"],
      load: r.load ?? null, note: r.note ?? null,
    })),
  })).filter((s) => s.rows.length);
  const out: Scorecard = {
    title: sc.title || "WORKOUT",
    format: sc.format ?? "OTHER",
    summary: sc.summary ?? "",
    timeCapSecs: sc.timeCapSecs ?? null,
    sections,
    totalReps: sc.totalReps ?? null,
    recordSplits: !!sc.recordSplits,
    tiebreak: sc.tiebreak ?? null,
    scoreInstructions: sc.scoreInstructions ?? "",
    divisionNotes: Array.isArray(sc.divisionNotes) ? sc.divisionNotes : [],
    teamNote: sc.teamNote ?? null,
    attempts: sc.attempts ?? null,
  };
  if (out.totalReps == null) out.totalReps = computeTotalReps(out);
  return out;
}
