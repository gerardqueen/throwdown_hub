// A judge scorecard, generated from a workout's description.
// Kept deliberately simple so organisers can correct it by hand.

export type ScorecardFormat =
  | "FOR_TIME"         // one pass through the rows, fastest wins (chippers, hybrid courses)
  | "ROUNDS_FOR_TIME"  // N rounds of the rows, for time
  | "AMRAP"            // as many rounds/reps as possible in the cap
  | "EMOM"             // every minute on the minute
  | "MAX_LOAD"         // lift attempts
  | "OTHER";

export type RowUnit = "reps" | "m" | "cal" | "kg" | "sec" | "other";

export interface ScorecardRow {
  label: string;           // "Wall Ball Shots"
  amount: number | null;   // 100
  unit: RowUnit;           // "reps"
  load: string | null;     // "9/6 kg" or "Pro 24/16 kg · Int 16/12 kg"
  note: string | null;     // "Partners split as they like"
}

export interface ScorecardSection {
  name: string | null;     // "Buy-in", "Part A", null for a single block
  repeat: number;          // rounds of this section (1 = once)
  rows: ScorecardRow[];
}

export interface Scorecard {
  title: string;
  format: ScorecardFormat;
  summary: string;               // one line for the judge: "For time · 12 stations · 60 min cap"
  timeCapSecs: number | null;
  sections: ScorecardSection[];
  totalReps: number | null;      // reps/cals for one full pass (used for CAP +reps scoring)
  recordSplits: boolean;         // record a split time at the end of each row
  tiebreak: string | null;       // "Time at the end of the 100 burpee box jumps"
  scoreInstructions: string;     // what the judge writes down
  divisionNotes: { division: string; note: string }[]; // per-division loads/standards
  teamNote: string | null;       // "Pairs: one athlete works at a time"
  attempts: number | null;       // MAX_LOAD: lift attempts allowed
}

/** JSON Schema used as the AI tool's input schema (keep in sync with the types above). */
export const SCORECARD_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "format", "summary", "timeCapSecs", "sections", "totalReps", "recordSplits", "tiebreak", "scoreInstructions", "divisionNotes", "teamNote", "attempts"],
  properties: {
    title: { type: "string", description: "Workout name in capitals as it should print, e.g. 'GRAFT HYBRID'." },
    format: { type: "string", enum: ["FOR_TIME", "ROUNDS_FOR_TIME", "AMRAP", "EMOM", "MAX_LOAD", "OTHER"] },
    summary: { type: "string", description: "One short line for the judge, e.g. 'For time · 12 stations · pairs split the work'." },
    timeCapSecs: { type: ["integer", "null"], description: "Time cap in seconds, or the AMRAP/EMOM duration. Null if none stated." },
    sections: {
      type: "array",
      description: "Blocks of movements in order. Use one section unless the workout has distinct parts, buy-ins/cash-outs or differently repeated blocks.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "repeat", "rows"],
        properties: {
          name: { type: ["string", "null"] },
          repeat: { type: "integer", minimum: 1, description: "How many times this block is performed (rounds). 1 for chippers and AMRAP blocks." },
          rows: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["label", "amount", "unit", "load", "note"],
              properties: {
                label: { type: "string", description: "Movement name only, no numbers, e.g. 'Sled Push'." },
                amount: { type: ["number", "null"], description: "Reps, metres, calories or seconds for this row in ONE round." },
                unit: { type: "string", enum: ["reps", "m", "cal", "kg", "sec", "other"] },
                load: { type: ["string", "null"], description: "Prescribed load(s) as written, e.g. '9/6 kg'. Null if none." },
                note: { type: ["string", "null"] },
              },
            },
          },
        },
      },
    },
    totalReps: { type: ["integer", "null"], description: "Total reps + calories for one complete workout (all sections × repeats), excluding metres and seconds. Null for AMRAP/EMOM/MAX_LOAD." },
    recordSplits: { type: "boolean", description: "True when the judge should note a split time after each row (chippers, runs, hybrid courses)." },
    tiebreak: { type: ["string", "null"], description: "Where the tiebreak time is taken, if stated." },
    scoreInstructions: { type: "string", description: "Exactly what the judge records as the score, e.g. 'Finish time, or reps completed at the 12:00 cap'." },
    divisionNotes: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["division", "note"], properties: { division: { type: "string" }, note: { type: "string" } } },
      description: "Per-division differences in loads, heights or movements, if the description gives them.",
    },
    teamNote: { type: ["string", "null"], description: "How team members share the work, if it is a team workout." },
    attempts: { type: ["integer", "null"], description: "For MAX_LOAD: number of lift attempts. Otherwise null." },
  },
} as const;

/** Total reps/calories for one complete pass (used when the organiser hasn't entered it). */
export function computeTotalReps(sc: Pick<Scorecard, "sections" | "format">): number | null {
  if (sc.format === "AMRAP" || sc.format === "EMOM" || sc.format === "MAX_LOAD") return null;
  let total = 0, any = false;
  for (const s of sc.sections) for (const r of s.rows) {
    if ((r.unit === "reps" || r.unit === "cal") && r.amount) { total += r.amount * Math.max(1, s.repeat); any = true; }
  }
  return any ? total : null;
}
