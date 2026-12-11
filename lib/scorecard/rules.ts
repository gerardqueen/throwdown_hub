// Rule-based scorecard parser: used when no ANTHROPIC_API_KEY is set, and as a safety net
// if the AI call fails. Handles the common layouts: "For time:", "AMRAP 12:", "3 rounds of:",
// one movement per line with the amount at the start or end.

import { computeTotalReps, type RowUnit, type Scorecard, type ScorecardRow, type ScorecardSection } from "./types";
import type { ScoreType } from "../scoring";

const UNIT_WORDS: [RegExp, RowUnit][] = [
  [/^(m|metres?|meters?)$/i, "m"],
  [/^(cal|cals|calories)$/i, "cal"],
  [/^(reps?)$/i, "reps"],
  [/^(s|sec|secs|seconds)$/i, "sec"],
  [/^(kg)$/i, "kg"],
];

function unitOf(word: string | undefined): RowUnit | null {
  if (!word) return null;
  for (const [re, u] of UNIT_WORDS) if (re.test(word)) return u;
  return null;
}

const LOAD_RE = /\(?@?\s*(\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?\s*kg|\d+(?:\.\d+)?\s*kg)\)?/i;

export function parseLine(raw: string): ScorecardRow | null {
  let line = raw.replace(/^\s*[-•*–]\s*/, "").replace(/^\s*\d+[.)]\s+(?=\D)/, "").trim();
  if (!line || /:$/.test(line)) return null;
  let load: string | null = null;
  const lm = line.match(LOAD_RE);
  if (lm) { load = lm[1].replace(/\s+/g, " ").replace(/\s*\/\s*/, "/"); line = line.replace(lm[0], "").trim(); }

  // "100 Wall Ball Shots" / "20 cal Row" / "2000m Bike Erg"
  let m = line.match(/^(\d+(?:\.\d+)?)\s*([a-z]+)?\s+(.+)$/i);
  if (m) {
    const u = unitOf(m[2]);
    const label = (u ? m[3] : `${m[2] ?? ""} ${m[3]}`).trim();
    return { label: tidy(label), amount: Number(m[1]), unit: u ?? "reps", load, note: null };
  }
  // "Sled Push 100m" / "Row 1000 m" / "Ski 20 cal"
  m = line.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*([a-z]+)?$/i);
  if (m) {
    const u = unitOf(m[3]);
    return { label: tidy(m[1]), amount: Number(m[2]), unit: u ?? "reps", load, note: null };
  }
  return { label: tidy(line), amount: null, unit: "other", load, note: null };
}

function tidy(s: string) {
  return s.replace(/\s+/g, " ").replace(/^of\s+/i, "").replace(/[,;]$/, "").trim().replace(/\b\w/g, (c) => c.toUpperCase());
}

function minutes(text: string, re: RegExp) {
  const m = text.match(re);
  return m ? Math.round(Number(m[1]) * 60) : null;
}

export function parseWithRules(w: { name: string; description: string | null; scoreType: ScoreType; timeCapSecs: number | null; hasTiebreak: boolean }): Scorecard {
  const text = (w.description ?? "").replace(/\r/g, "");
  const lower = text.toLowerCase();
  let format: Scorecard["format"] = "FOR_TIME";
  let cap = w.timeCapSecs;
  let repeat = 1;

  const amrap = lower.match(/amrap\s*(\d+(?:\.\d+)?)/);
  const emom = lower.match(/e(?:\d+)?mom\s*(\d+)/);
  const rounds = lower.match(/(\d+)\s*rounds?\b/);
  if (w.scoreType === "LOAD" || /\b1\s*rm\b|max(imum)? (load|weight)|best .*(lift|clean|snatch|jerk)/.test(lower)) format = "MAX_LOAD";
  else if (amrap) { format = "AMRAP"; cap = cap ?? Math.round(Number(amrap[1]) * 60); }
  else if (emom) { format = "EMOM"; cap = cap ?? Number(emom[1]) * 60; }
  else if (rounds && !/as many/.test(lower)) { format = "ROUNDS_FOR_TIME"; repeat = Number(rounds[1]); }
  cap = cap ?? minutes(lower, /(\d+(?:\.\d+)?)\s*(?:min(?:ute)?s?)\s*(?:time\s*)?cap/) ?? minutes(lower, /cap[:\s]+(\d+(?:\.\d+)?)\s*min/);

  // Lines that describe the workout rather than list a movement
  const tieLine = text.split("\n").map((l) => l.trim()).find((l) => /^tie-?break/i.test(l));
  const isMeta = (l: string) => /^\s*(for time|amrap|emom|\d+\s*rounds?|time ?cap|\d+\s*min|tie-?break|score|note)/i.test(l.trim());
  let rows = text.split("\n")
    .filter((l) => !isMeta(l))
    .map(parseLine)
    .filter((r): r is ScorecardRow => !!r && r.label.length > 1);

  // Lift workouts written as a sentence: pick out the lift, attempts and partners
  let attempts: number | null = null;
  if (format === "MAX_LOAD") {
    const lift = lower.match(/(clean (?:and|&) jerk|clean|snatch|deadlift|back squat|front squat|overhead squat|thruster|jerk|push press|bench press)(?:\s*\(([^)]+)\))?/);
    const att = lower.match(/(\d+)\s*attempts?/);
    attempts = /unlimited attempts/.test(lower) ? 8 : att ? Number(att[1]) : 3;
    if (lift && (!rows.length || rows.every((r) => r.unit === "other"))) {
      const name = tidy(lift[1].replace(" and ", " & ")) + (lift[2] ? ` (${lift[2]})` : "");
      rows = /partner|pair|each athlete/.test(lower)
        ? [{ label: `Partner A — ${name}`, amount: null, unit: "kg", load: null, note: null }, { label: `Partner B — ${name}`, amount: null, unit: "kg", load: null, note: null }]
        : [{ label: name, amount: null, unit: "kg", load: null, note: null }];
    }
    cap = cap ?? minutes(lower, /(\d+)[-\s]*min(?:ute)?s?\s*window/) ?? minutes(lower, /in\s*(\d+)\s*min/);
  }

  const sections: ScorecardSection[] = [{ name: null, repeat, rows: format === "MAX_LOAD" && rows.length === 0 ? [{ label: w.name, amount: null, unit: "kg", load: null, note: null }] : rows }];
  const sc: Scorecard = {
    title: w.name.toUpperCase(),
    format,
    summary: [
      { FOR_TIME: "For time", ROUNDS_FOR_TIME: `${repeat} rounds for time`, AMRAP: "AMRAP", EMOM: "EMOM", MAX_LOAD: "Max load", OTHER: "Workout" }[format],
      rows.length && format !== "MAX_LOAD" ? `${rows.length} movements` : null,
      cap ? `${Math.round(cap / 60)} min ${format === "AMRAP" || format === "EMOM" ? "" : format === "MAX_LOAD" ? "window" : "cap"}`.trim() : null,
    ].filter(Boolean).join(" · "),
    timeCapSecs: cap,
    sections,
    totalReps: null,
    recordSplits: format === "FOR_TIME" && rows.length >= 3,
    tiebreak: tieLine ? tieLine.replace(/^tie-?break\s*[:\-–]?\s*/i, "").replace(/\.$/, "").replace(/^\w/, (c) => c.toUpperCase()) : w.hasTiebreak ? "Record the time shown when the tiebreak point is reached" : null,
    scoreInstructions:
      format === "AMRAP" ? "Total reps completed (rounds + extra reps)" :
      format === "MAX_LOAD" ? (rows.length > 1 ? "Each partner's heaviest successful lift, added together" : "Heaviest successful lift") :
      cap ? `Finish time, or reps completed at the ${Math.round(cap / 60)}:00 cap` : "Finish time",
    divisionNotes: [],
    teamNote: /as a pair|partners?|split the work|one (athlete )?working at a time/.test(lower) ? (text.split("\n").find((l) => /pair|partner|split the work/i.test(l)) ?? "").replace(/[:.]\s*$/, "").trim() || null : null,
    attempts: format === "MAX_LOAD" ? attempts ?? 3 : null,
  };
  sc.totalReps = computeTotalReps(sc);
  return sc;
}

// ── Editable text form ────────────────────────────────────────────────
//   # Part A x3          (section header, optional "xN" = rounds)
//   Wall Ball Shots | 100 | reps | 9/6 kg | note
export function scorecardToText(sc: Scorecard): string {
  return sc.sections.map((s) => {
    const head = s.name || s.repeat > 1 ? `# ${s.name ?? "Rounds"}${s.repeat > 1 ? ` x${s.repeat}` : ""}\n` : "";
    return head + s.rows.map((r) => [r.label, r.amount ?? "", r.unit, r.load ?? "", r.note ?? ""].join(" | ").replace(/( \| )+$/, "")).join("\n");
  }).join("\n\n");
}

export function textToSections(text: string): ScorecardSection[] {
  const out: ScorecardSection[] = [];
  let cur: ScorecardSection | null = null;
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      const m = line.replace(/^#+\s*/, "").match(/^(.*?)(?:\s+x(\d+))?$/i)!;
      cur = { name: m[1] || null, repeat: m[2] ? Number(m[2]) : 1, rows: [] };
      out.push(cur);
      continue;
    }
    if (!cur) { cur = { name: null, repeat: 1, rows: [] }; out.push(cur); }
    const [label, amount, unit, load, note] = line.split("|").map((x) => x.trim());
    cur.rows.push({
      label,
      amount: amount ? Number(amount) || null : null,
      unit: (["reps", "m", "cal", "kg", "sec", "other"].includes(unit) ? unit : "reps") as RowUnit,
      load: load || null,
      note: note || null,
    });
  }
  return out.filter((s) => s.rows.length);
}
