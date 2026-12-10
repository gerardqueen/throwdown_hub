// Throwdown Hub scoring engine — pure functions, no database access.
//
// Model (matches how GRAFT events are scored):
//  • Each workout is ranked within a division. Ties share a placing (1, 2, 2, 4).
//  • RANK_POINTS: points = placing × workout weight; lowest total wins.
//    TABLE_POINTS: placing → table (100, 96, 92 …); highest total wins.
//  • A missing score earns last-place points (RANK) or 0 (TABLE).
//  • Overall ties are broken on best finishes (most 1sts, then 2nds…), then the final workout.
//  • TIME_CAP_REPS: finishers rank above capped athletes; capped athletes rank by reps short,
//    then by tiebreak time.
//  • SUM_INDIVIDUAL team workouts (qualifiers): every member does the workout alone and the
//    team result is the sum. A team missing any member's score has no score for that workout.

export type ScoreType = "TIME" | "TIME_CAP_REPS" | "REPS" | "LOAD" | "DISTANCE" | "CALORIES" | "POINTS";
export type ScoringMethod = "RANK_POINTS" | "TABLE_POINTS";
export type ScoreStatus = "SUBMITTED" | "APPROVED" | "PENALISED" | "REJECTED";

export interface WorkoutDef {
  id: string;
  name: string;
  scoreType: ScoreType;
  teamScoring: "TEAM_SINGLE" | "SUM_INDIVIDUAL";
  timeCapSecs?: number | null;
  totalReps?: number | null;
  weight?: number;
  sort?: number;
}

export interface RawScore {
  workoutId: string;
  memberSlot: number;
  timeSecs?: number | null;
  capped?: boolean;
  repsShort?: number | null;
  value?: number | null;
  tiebreakSecs?: number | null;
  status: ScoreStatus;
  penaltyPct?: number;
}

export interface Entry {
  id: string;
  name: string;
  subtitle?: string | null; // gym / affiliate
  teamSize: number;
  withdrawn?: boolean;
  scores: RawScore[];
}

/** A comparable result: lower is always better, compared field by field. */
export interface Comparable {
  group: number;   // 0 = finished / normal, 1 = capped
  primary: number;
  tiebreak: number | null;
  provisional: boolean; // contains an unreviewed score
  display: string;
  tiebreakDisplay: string | null;
}

const HIGHER_IS_BETTER: ScoreType[] = ["REPS", "LOAD", "DISTANCE", "CALORIES", "POINTS"];

export function isHigherBetter(t: ScoreType) {
  return HIGHER_IS_BETTER.includes(t);
}

// ── Formatting ─────────────────────────────────────────────────────────
export function formatTime(secs: number): string {
  const s = Math.round(secs * 100) / 100;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const secStr = Number.isInteger(sec) ? String(sec).padStart(2, "0") : sec.toFixed(2).padStart(5, "0");
  return h > 0 ? `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${secStr}` : `${String(m).padStart(2, "0")}:${secStr}`;
}

export function parseTime(input: string): number | null {
  const t = input.trim();
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t); // plain seconds
  const parts = t.split(":").map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;
  const nums = parts.map(Number);
  return nums.length === 3 ? nums[0] * 3600 + nums[1] * 60 + nums[2] : nums[0] * 60 + nums[1];
}

const UNIT: Record<ScoreType, string> = {
  TIME: "", TIME_CAP_REPS: "", REPS: "reps", LOAD: "kg", DISTANCE: "m", CALORIES: "cal", POINTS: "pts",
};

export function scoreTypeLabel(t: ScoreType): string {
  return {
    TIME: "For time — fastest wins",
    TIME_CAP_REPS: "For time with cap — reps short if capped",
    REPS: "Reps — most wins",
    LOAD: "Load (kg) — heaviest wins",
    DISTANCE: "Distance (m) — furthest wins",
    CALORIES: "Calories — most wins",
    POINTS: "Points — most wins",
  }[t];
}

function fmtNum(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
}

// ── Single score → comparable ──────────────────────────────────────────
function counted(s: RawScore) {
  return s.status !== "REJECTED";
}

function single(s: RawScore, w: WorkoutDef): Comparable | null {
  if (!counted(s)) return null;
  const pen = Math.max(0, Math.min(1, s.penaltyPct ?? 0));
  const provisional = s.status === "SUBMITTED";
  const tb = s.tiebreakSecs ?? null;
  const tbDisp = tb != null ? formatTime(tb) : null;

  if (w.scoreType === "TIME" || w.scoreType === "TIME_CAP_REPS") {
    if (w.scoreType === "TIME_CAP_REPS" && s.capped) {
      if (s.repsShort == null) return null;
      const short = s.repsShort + Math.round(pen * (w.totalReps ?? 0));
      return { group: 1, primary: short, tiebreak: tb, provisional, display: `CAP +${short}`, tiebreakDisplay: tbDisp };
    }
    if (s.timeSecs == null) return null;
    const t = s.timeSecs * (1 + pen);
    return { group: 0, primary: t, tiebreak: tb, provisional, display: formatTime(t), tiebreakDisplay: tbDisp };
  }
  if (s.value == null) return null;
  const v = s.value * (1 - pen);
  return { group: 0, primary: -v, tiebreak: tb, provisional, display: `${fmtNum(v)} ${UNIT[w.scoreType]}`.trim(), tiebreakDisplay: tbDisp };
}

/** Combine one entry's scores for a workout into a single comparable result. */
export function entryResult(entry: Entry, w: WorkoutDef): Comparable | null {
  const mine = entry.scores.filter((s) => s.workoutId === w.id);
  if (w.teamScoring === "TEAM_SINGLE" || entry.teamSize <= 1) {
    const s = mine.find((x) => x.memberSlot === 0) ?? mine[0];
    return s ? single(s, w) : null;
  }
  // SUM_INDIVIDUAL: need every member's score
  const parts: Comparable[] = [];
  for (let slot = 0; slot < entry.teamSize; slot++) {
    const s = mine.find((x) => x.memberSlot === slot);
    const c = s ? single(s, w) : null;
    if (!c) return null;
    parts.push(c);
  }
  const provisional = parts.some((p) => p.provisional);
  const tbs = parts.map((p) => p.tiebreak);
  const tiebreak = tbs.every((t) => t != null) ? (tbs as number[]).reduce((a, b) => a + b, 0) : null;
  const tiebreakDisplay = tiebreak != null ? formatTime(tiebreak) : null;

  if (w.scoreType === "TIME" || w.scoreType === "TIME_CAP_REPS") {
    const anyCapped = parts.some((p) => p.group === 1);
    if (anyCapped) {
      const short = parts.reduce((a, p) => a + (p.group === 1 ? p.primary : 0), 0);
      return { group: 1, primary: short, tiebreak, provisional, display: `CAP +${short}`, tiebreakDisplay };
    }
    const total = parts.reduce((a, p) => a + p.primary, 0);
    return { group: 0, primary: total, tiebreak, provisional, display: formatTime(total), tiebreakDisplay };
  }
  const total = parts.reduce((a, p) => a + p.primary, 0); // negative values
  return { group: 0, primary: total, tiebreak, provisional, display: `${fmtNum(-total)} ${UNIT[w.scoreType]}`.trim(), tiebreakDisplay };
}

export function compare(a: Comparable, b: Comparable): number {
  if (a.group !== b.group) return a.group - b.group;
  if (a.primary !== b.primary) return a.primary - b.primary;
  if (a.tiebreak != null && b.tiebreak != null && a.tiebreak !== b.tiebreak) return a.tiebreak - b.tiebreak;
  if (a.tiebreak != null && b.tiebreak == null) return -1;
  if (a.tiebreak == null && b.tiebreak != null) return 1;
  return 0;
}

// ── Points table ───────────────────────────────────────────────────────
export function tablePoints(rank: number): number {
  // 100, 96, 92 … 64 (ranks 1–10), then −2 per place down to a floor of 2
  if (rank <= 10) return 100 - (rank - 1) * 4;
  return Math.max(2, 64 - (rank - 10) * 2);
}

// ── Leaderboard ────────────────────────────────────────────────────────
export interface WorkoutCell {
  workoutId: string;
  rank: number | null;
  points: number;
  display: string | null;
  tiebreakDisplay: string | null;
  provisional: boolean;
}

export interface Row {
  entryId: string;
  name: string;
  subtitle?: string | null;
  rank: number | null; // null for withdrawn
  total: number;
  withdrawn: boolean;
  cells: WorkoutCell[];
}

export function buildLeaderboard(entries: Entry[], workouts: WorkoutDef[], method: ScoringMethod = "RANK_POINTS"): Row[] {
  const ws = [...workouts].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const active = entries.filter((e) => !e.withdrawn);
  const n = active.length;
  const cellsByEntry = new Map<string, WorkoutCell[]>(active.map((e) => [e.id, []]));

  for (const w of ws) {
    const weight = w.weight ?? 1;
    const results = active.map((e) => ({ e, r: entryResult(e, w) }));
    const scored = results.filter((x) => x.r) as { e: Entry; r: Comparable }[];
    scored.sort((a, b) => compare(a.r, b.r));
    const rankOf = new Map<string, number>();
    scored.forEach((x, i) => {
      const prev = scored[i - 1];
      const rank = prev && compare(prev.r, x.r) === 0 ? rankOf.get(prev.e.id)! : i + 1;
      rankOf.set(x.e.id, rank);
    });
    for (const { e, r } of results) {
      const rank = rankOf.get(e.id) ?? null;
      const points =
        method === "RANK_POINTS"
          ? (rank ?? Math.max(n, scored.length + 1)) * weight
          : rank ? tablePoints(rank) * weight : 0;
      cellsByEntry.get(e.id)!.push({
        workoutId: w.id,
        rank,
        points: round2(points),
        display: r?.display ?? null,
        tiebreakDisplay: r?.tiebreakDisplay ?? null,
        provisional: r?.provisional ?? false,
      });
    }
  }

  const rows: Row[] = active.map((e) => {
    const cells = cellsByEntry.get(e.id)!;
    return { entryId: e.id, name: e.name, subtitle: e.subtitle, rank: null, total: round2(cells.reduce((a, c) => a + c.points, 0)), withdrawn: false, cells };
  });

  const better = method === "RANK_POINTS" ? 1 : -1;
  const cmpRows = (a: Row, b: Row) => {
    if (a.total !== b.total) return (a.total - b.total) * better;
    // best overall finishes: compare sorted placings lexicographically
    const pa = a.cells.map((c) => c.rank ?? Infinity).sort((x, y) => x - y);
    const pb = b.cells.map((c) => c.rank ?? Infinity).sort((x, y) => x - y);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      if (pa[i] !== pb[i]) return (pa[i] ?? Infinity) - (pb[i] ?? Infinity);
    }
    // then the final workout
    for (let i = a.cells.length - 1; i >= 0; i--) {
      const ra = a.cells[i].rank ?? Infinity, rb = b.cells[i].rank ?? Infinity;
      if (ra !== rb) return ra - rb;
    }
    return 0;
  };
  rows.sort((a, b) => cmpRows(a, b) || a.name.localeCompare(b.name));
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.rank = prev && cmpRows(prev, r) === 0 ? prev.rank : i + 1;
  });

  const wd: Row[] = entries
    .filter((e) => e.withdrawn)
    .map((e) => ({ entryId: e.id, name: e.name, subtitle: e.subtitle, rank: null, total: 0, withdrawn: true, cells: ws.map((w) => ({ workoutId: w.id, rank: null, points: 0, display: null, tiebreakDisplay: null, provisional: false })) }));

  return [...rows, ...wd];
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
