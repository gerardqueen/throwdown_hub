// Ready-made scorecards for the workouts already on the site, so organisers can see and print
// them before an ANTHROPIC_API_KEY is added. They follow exactly the format the AI produces.
// Applied on deploy (db/setup.ts) only where a workout has no scorecard yet.

import type { Scorecard } from "../lib/scorecard/types";

const base = { divisionNotes: [], teamNote: null, attempts: null, tiebreak: null, timeCapSecs: null } satisfies Partial<Scorecard>;

export const HYBRID_SCORECARD: Scorecard = {
  ...base,
  title: "GRAFT HYBRID",
  format: "FOR_TIME",
  summary: "For time · 12 stations · pairs split the work",
  sections: [{
    name: null, repeat: 1, rows: [
      { label: "Sled Push", amount: 100, unit: "m", load: null, note: null },
      { label: "Bike Erg", amount: 2000, unit: "m", load: null, note: null },
      { label: "Burpee Box Jumps", amount: 100, unit: "reps", load: null, note: null },
      { label: "Row", amount: 1000, unit: "m", load: null, note: null },
      { label: "Wall Ball Shots", amount: 100, unit: "reps", load: null, note: null },
      { label: "Ski", amount: 1000, unit: "m", load: null, note: null },
      { label: "Sled Pull", amount: 60, unit: "m", load: null, note: null },
      { label: "Bike Erg", amount: 2000, unit: "m", load: null, note: null },
      { label: "Farmers Carry", amount: 240, unit: "m", load: null, note: null },
      { label: "Row", amount: 1000, unit: "m", load: null, note: null },
      { label: "DB Lunge", amount: 100, unit: "m", load: null, note: null },
      { label: "Ski", amount: 1000, unit: "m", load: null, note: null },
    ],
  }],
  totalReps: 200,
  recordSplits: true,
  scoreInstructions: "Finish time at the end of the final 1000 m ski",
  teamNote: "Pairs split the work between them as they choose",
  divisionNotes: [{ division: "Beginner / Intermediate / Pro", note: "Loads, sled weights and box heights per level are in the division standards" }],
};

export const SAMPLE_DESCRIPTIONS: Record<string, { old: string; text: string }> = {
  "Event 1 — Engine": { old: "For time: 2000m row, 60 wall balls, 1000m ski.", text: "For time, as a pair (one athlete working at a time):\n- 2000m Row\n- 60 Wall Balls (9/6 kg)\n- 1000m Ski" },
  "Event 2 — Chipper": { old: "12 min cap. 150 reps total.", text: "For time, 12 min cap:\n- 50 Double Unders\n- 40 Wall Balls (9/6 kg)\n- 30 Toes to Bar\n- 20 Power Cleans (60/40 kg)\n- 10 Bar Muscle-ups\nTiebreak: time at the end of the toes to bar." },
  "Event 3 — Lift": { old: "Combined best clean & jerk.", text: "Each partner has 3 attempts at a clean & jerk in a 6-minute window. Team score = partner A's best lift + partner B's best lift." },
  "Q1 — AMRAP 12": { old: "Sample workout.", text: "AMRAP 12:\n- 10 Burpees Over the Bar\n- 15 Wall Balls (9/6 kg)\n- 20 cal Row" },
  "Q2 — 1RM Snatch": { old: "Sample workout.", text: "Establish a 1-rep-max snatch (squat or power) in 10 minutes. Unlimited attempts." },
};

export const SAMPLE_SCORECARDS: Record<string, Scorecard> = {
  "Event 1 — Engine": {
    ...base, title: "EVENT 1 — ENGINE", format: "FOR_TIME", summary: "For time · 3 movements · pairs, one working at a time",
    sections: [{ name: null, repeat: 1, rows: [
      { label: "Row", amount: 2000, unit: "m", load: null, note: null },
      { label: "Wall Balls", amount: 60, unit: "reps", load: "9/6 kg", note: null },
      { label: "Ski", amount: 1000, unit: "m", load: null, note: null },
    ] }],
    totalReps: 60, recordSplits: true, scoreInstructions: "Finish time at the end of the 1000 m ski",
    teamNote: "One athlete works at a time; partners split the work as they choose",
  },
  "Event 2 — Chipper": {
    ...base, title: "EVENT 2 — CHIPPER", format: "FOR_TIME", summary: "For time · 5 movements · 12 min cap", timeCapSecs: 720,
    sections: [{ name: null, repeat: 1, rows: [
      { label: "Double Unders", amount: 50, unit: "reps", load: null, note: null },
      { label: "Wall Balls", amount: 40, unit: "reps", load: "9/6 kg", note: null },
      { label: "Toes to Bar", amount: 30, unit: "reps", load: null, note: null },
      { label: "Power Cleans", amount: 20, unit: "reps", load: "60/40 kg", note: null },
      { label: "Bar Muscle-ups", amount: 10, unit: "reps", load: null, note: null },
    ] }],
    totalReps: 150, recordSplits: true, tiebreak: "Time at the end of the toes to bar",
    scoreInstructions: "Finish time, or reps completed at the 12:00 cap (score = CAP + reps short of 150)",
  },
  "Event 3 — Lift": {
    ...base, title: "EVENT 3 — LIFT", format: "MAX_LOAD", summary: "Clean & jerk · 3 attempts each · 6 min window", timeCapSecs: 360,
    sections: [{ name: null, repeat: 1, rows: [
      { label: "Partner A — Clean & Jerk", amount: null, unit: "kg", load: null, note: null },
      { label: "Partner B — Clean & Jerk", amount: null, unit: "kg", load: null, note: null },
    ] }],
    totalReps: null, recordSplits: false, attempts: 3,
    scoreInstructions: "Each partner's heaviest successful lift; team score = both added together",
    teamNote: "Each partner has 3 attempts within the 6-minute window",
  },
  "Q1 — AMRAP 12": {
    ...base, title: "Q1 — AMRAP 12", format: "AMRAP", summary: "AMRAP 12 min · 45 reps per round", timeCapSecs: 720,
    sections: [{ name: null, repeat: 1, rows: [
      { label: "Burpees Over the Bar", amount: 10, unit: "reps", load: null, note: null },
      { label: "Wall Balls", amount: 15, unit: "reps", load: "9/6 kg", note: null },
      { label: "Row", amount: 20, unit: "cal", load: null, note: null },
    ] }],
    totalReps: null, recordSplits: false,
    scoreInstructions: "Total reps completed in 12:00 (full rounds × 45 + extra reps)",
  },
  "Q2 — 1RM Snatch": {
    ...base, title: "Q2 — 1RM SNATCH", format: "MAX_LOAD", summary: "1-rep-max snatch · 10 min window · unlimited attempts", timeCapSecs: 600,
    sections: [{ name: null, repeat: 1, rows: [{ label: "Snatch (squat or power)", amount: null, unit: "kg", load: null, note: "Unlimited attempts in 10 minutes" }] }],
    totalReps: null, recordSplits: false, attempts: 8,
    scoreInstructions: "Heaviest successful snatch in kg",
  },
};
