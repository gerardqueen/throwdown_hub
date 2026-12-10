import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLeaderboard, parseTime, formatTime, type Entry, type WorkoutDef } from "./scoring";

const timeW: WorkoutDef = { id: "w1", name: "Hybrid", scoreType: "TIME", teamScoring: "TEAM_SINGLE", sort: 1 };
const capW: WorkoutDef = { id: "w2", name: "Capped", scoreType: "TIME_CAP_REPS", teamScoring: "TEAM_SINGLE", timeCapSecs: 720, totalReps: 150, sort: 2 };
const loadW: WorkoutDef = { id: "w3", name: "1RM", scoreType: "LOAD", teamScoring: "TEAM_SINGLE", sort: 3 };

const e = (id: string, scores: Entry["scores"], extra: Partial<Entry> = {}): Entry => ({ id, name: id, teamSize: 1, scores, ...extra });

test("time parsing and formatting", () => {
  assert.equal(parseTime("12:03"), 723);
  assert.equal(parseTime("1:02:16"), 3736);
  assert.equal(parseTime("bad"), null);
  assert.equal(formatTime(2888), "48:08");
  assert.equal(formatTime(3736), "01:02:16");
});

test("ranks a single for-time workout, lowest points wins, WD at bottom", () => {
  const rows = buildLeaderboard([
    e("B", [{ workoutId: "w1", memberSlot: 0, timeSecs: 3027, status: "APPROVED" }]),
    e("A", [{ workoutId: "w1", memberSlot: 0, timeSecs: 2888, status: "APPROVED" }]),
    e("WD", [], { withdrawn: true }),
  ], [timeW]);
  assert.deepEqual(rows.map((r) => [r.name, r.rank, r.total]), [["A", 1, 1], ["B", 2, 2], ["WD", null, 0]]);
  assert.equal(rows[0].cells[0].display, "48:08");
});

test("time-capped: finishers beat capped, capped ranked by reps short then tiebreak", () => {
  const rows = buildLeaderboard([
    e("capped25", [{ workoutId: "w2", memberSlot: 0, capped: true, repsShort: 25, tiebreakSecs: 400, status: "APPROVED" }]),
    e("finished", [{ workoutId: "w2", memberSlot: 0, timeSecs: 715, status: "APPROVED" }]),
    e("capped10", [{ workoutId: "w2", memberSlot: 0, capped: true, repsShort: 10, tiebreakSecs: 500, status: "APPROVED" }]),
    e("capped10fast", [{ workoutId: "w2", memberSlot: 0, capped: true, repsShort: 10, tiebreakSecs: 450, status: "APPROVED" }]),
  ], [capW]);
  assert.deepEqual(rows.map((r) => r.name), ["finished", "capped10fast", "capped10", "capped25"]);
  assert.equal(rows[3].cells[0].display, "CAP +25");
});

test("ties share placing; overall tie broken on best finishes", () => {
  const rows = buildLeaderboard([
    e("X", [{ workoutId: "w1", memberSlot: 0, timeSecs: 600, status: "APPROVED" }, { workoutId: "w3", memberSlot: 0, value: 100, status: "APPROVED" }]),
    e("Y", [{ workoutId: "w1", memberSlot: 0, timeSecs: 610, status: "APPROVED" }, { workoutId: "w3", memberSlot: 0, value: 120, status: "APPROVED" }]),
    e("Z", [{ workoutId: "w1", memberSlot: 0, timeSecs: 620, status: "APPROVED" }, { workoutId: "w3", memberSlot: 0, value: 120, status: "APPROVED" }]),
  ], [timeW, loadW]);
  // load: Y & Z tie for 1st (1,1), X 3rd. totals: X=1+3=4, Y=2+1=3, Z=3+1=4
  // X [1,3] and Z [3,1] tie on best finishes → decided by the final workout, where Z was 1st
  assert.deepEqual(rows.map((r) => [r.name, r.total, r.rank]), [["Y", 3, 1], ["Z", 4, 2], ["X", 4, 3]]);
});

test("missing scores earn last-place points; rejected scores don't count", () => {
  const rows = buildLeaderboard([
    e("A", [{ workoutId: "w1", memberSlot: 0, timeSecs: 600, status: "APPROVED" }]),
    e("B", [{ workoutId: "w1", memberSlot: 0, timeSecs: 500, status: "REJECTED" }]),
    e("C", []),
  ], [timeW]);
  assert.equal(rows[0].name, "A");
  assert.equal(rows[0].total, 1);
  assert.equal(rows[1].total, 3);
});

test("penalty adds % to time and removes % from reps", () => {
  const repsW: WorkoutDef = { id: "r", name: "AMRAP", scoreType: "REPS", teamScoring: "TEAM_SINGLE" };
  const rows = buildLeaderboard([
    e("pen", [{ workoutId: "r", memberSlot: 0, value: 200, penaltyPct: 0.1, status: "PENALISED" }]),
    e("clean", [{ workoutId: "r", memberSlot: 0, value: 190, status: "APPROVED" }]),
  ], [repsW]);
  assert.deepEqual(rows.map((r) => r.name), ["clean", "pen"]);
  assert.equal(rows[1].cells[0].display, "180 reps");
});

test("SUM_INDIVIDUAL team qualifier adds every member, incomplete team has no score", () => {
  const sumW: WorkoutDef = { id: "q1", name: "Q1", scoreType: "REPS", teamScoring: "SUM_INDIVIDUAL" };
  const rows = buildLeaderboard([
    e("full", [0, 1, 2, 3].map((slot) => ({ workoutId: "q1", memberSlot: slot, value: 100, status: "APPROVED" as const })), { teamSize: 4 }),
    e("partial", [0, 1, 2].map((slot) => ({ workoutId: "q1", memberSlot: slot, value: 200, status: "APPROVED" as const })), { teamSize: 4 }),
  ], [sumW]);
  assert.equal(rows[0].name, "full");
  assert.equal(rows[0].cells[0].display, "400 reps");
  assert.equal(rows[1].cells[0].rank, null);
});

test("table points: highest total wins", () => {
  const rows = buildLeaderboard([
    e("A", [{ workoutId: "w1", memberSlot: 0, timeSecs: 600, status: "APPROVED" }]),
    e("B", [{ workoutId: "w1", memberSlot: 0, timeSecs: 700, status: "APPROVED" }]),
  ], [timeW], "TABLE_POINTS");
  assert.deepEqual(rows.map((r) => [r.name, r.total]), [["A", 100], ["B", 96]]);
});

test("submitted scores are shown as provisional", () => {
  const rows = buildLeaderboard([e("A", [{ workoutId: "w1", memberSlot: 0, timeSecs: 600, status: "SUBMITTED" }])], [timeW]);
  assert.equal(rows[0].cells[0].provisional, true);
});
