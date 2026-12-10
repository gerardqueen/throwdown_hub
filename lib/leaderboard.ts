import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "./db";
import { buildLeaderboard, type Entry, type RawScore, type Row, type WorkoutDef } from "./scoring";

type Workout = typeof schema.workouts.$inferSelect;

export function workoutAppliesTo(w: Pick<Workout, "divisionIds">, divisionId: string) {
  if (!w.divisionIds) return true;
  const ids = w.divisionIds.split(",").map((s) => s.trim()).filter(Boolean);
  return ids.length === 0 || ids.includes(divisionId);
}

export function workoutIsReleased(w: Pick<Workout, "releaseAt">, now = new Date()) {
  return !w.releaseAt || w.releaseAt <= now;
}

export function workoutIsOpen(w: Pick<Workout, "releaseAt" | "deadlineAt">, now = new Date()) {
  return workoutIsReleased(w, now) && (!w.deadlineAt || w.deadlineAt > now);
}

export interface LeaderboardResult {
  workouts: Pick<Workout, "id" | "name" | "scoreType" | "sort">[];
  rows: Row[];
  hiddenUntilDeadline: string[]; // workout ids whose scores are hidden from the public
}

/**
 * Build a division leaderboard.
 *  admin: everything, incl. unreviewed scores
 *  finalOnly: only judged scores (used to issue invitations)
 */
export async function divisionLeaderboard(eventId: string, divisionId: string, opts: { admin?: boolean; finalOnly?: boolean } = {}): Promise<LeaderboardResult> {
  const now = new Date();
  const event = await db.query.events.findFirst({ where: eq(schema.events.id, eventId) });
  const division = await db.query.divisions.findFirst({ where: eq(schema.divisions.id, divisionId) });
  if (!event || !division) return { workouts: [], rows: [], hiddenUntilDeadline: [] };

  let ws = (await db.query.workouts.findMany({ where: eq(schema.workouts.eventId, eventId), orderBy: (w, { asc }) => [asc(w.sort), asc(w.name)] }))
    .filter((w) => workoutAppliesTo(w, divisionId));
  if (!opts.admin) ws = ws.filter((w) => workoutIsReleased(w, now));

  // Online qualifiers: hide scores from the public until the workout deadline passes
  const hidden = !opts.admin && event.kind === "ONLINE_QUALIFIER" ? ws.filter((w) => w.deadlineAt && w.deadlineAt > now).map((w) => w.id) : [];

  const regs = await db.query.registrations.findMany({
    where: and(eq(schema.registrations.eventId, eventId), eq(schema.registrations.divisionId, divisionId), inArray(schema.registrations.status, ["CONFIRMED", "WITHDRAWN"])),
    with: { captain: true, gym: true, scores: true },
  });

  const entries: Entry[] = regs.map((r) => ({
    id: r.id,
    name: r.teamName || `${r.captain.firstName} ${r.captain.lastName}`,
    subtitle: r.gym?.name ?? null,
    teamSize: division.teamSize,
    withdrawn: r.status === "WITHDRAWN",
    scores: r.scores
      .filter((s) => !hidden.includes(s.workoutId))
      .filter((s) => !opts.finalOnly || s.status === "APPROVED" || s.status === "PENALISED")
      .map<RawScore>((s) => ({
        workoutId: s.workoutId, memberSlot: s.memberSlot, timeSecs: s.timeSecs, capped: s.capped, repsShort: s.repsShort,
        value: s.value, tiebreakSecs: s.tiebreakSecs, status: s.status, penaltyPct: s.penaltyPct,
      })),
  }));

  const defs: WorkoutDef[] = ws.map((w) => ({ id: w.id, name: w.name, scoreType: w.scoreType, teamScoring: w.teamScoring, timeCapSecs: w.timeCapSecs, totalReps: w.totalReps, weight: w.weight, sort: w.sort }));
  const rows = buildLeaderboard(entries, defs, event.scoringMethod);
  return { workouts: ws.map((w) => ({ id: w.id, name: w.name, scoreType: w.scoreType, sort: w.sort })), rows, hiddenUntilDeadline: hidden };
}

/** Final placing for each of a user's registrations (for dashboards / profiles). */
export async function placingFor(registrationId: string) {
  const reg = await db.query.registrations.findFirst({ where: eq(schema.registrations.id, registrationId) });
  if (!reg) return null;
  const lb = await divisionLeaderboard(reg.eventId, reg.divisionId);
  const row = lb.rows.find((r) => r.entryId === reg.id);
  const field = lb.rows.filter((r) => !r.withdrawn).length;
  return row ? { rank: row.rank, total: row.total, field } : null;
}
