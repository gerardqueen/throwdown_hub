import { test } from "node:test";
import assert from "node:assert/strict";
import { parseWithRules, parseLine, scorecardToText, textToSections } from "./rules";
import { SAMPLE_DESCRIPTIONS } from "../../db/scorecard-examples";

const W = (description: string, scoreType: any = "TIME") => ({ name: "Test", description, scoreType, timeCapSecs: null, hasTiebreak: false });

test("parses amount-first and amount-last lines", () => {
  assert.deepEqual(parseLine("- 100 Wall Ball Shots"), { label: "Wall Ball Shots", amount: 100, unit: "reps", load: null, note: null });
  assert.deepEqual(parseLine("Sled Push 100m"), { label: "Sled Push", amount: 100, unit: "m", load: null, note: null });
  assert.deepEqual(parseLine("- 20 cal Row"), { label: "Row", amount: 20, unit: "cal", load: null, note: null });
  assert.equal(parseLine("- 40 Wall Balls (9/6 kg)")!.load, "9/6 kg");
});

test("hybrid course → for time, 12 rows, 200 reps, splits", () => {
  const sc = parseWithRules(W("For time:\n\nSled Push 100m\n\nBike Erg 2000m\n\n100 Burpee Box Jumps\n\nRow 1000m\n\n100 Wall Ball Shots\n\nSki 1000m\n\nSled Pull 60m\n\nBike Erg 2000m\n\nFarmers Carry 240m\n\nRow 1000m\n\nDB Lunge 100m\n\nSki 1000m"));
  assert.equal(sc.format, "FOR_TIME");
  assert.equal(sc.sections[0].rows.length, 12);
  assert.equal(sc.totalReps, 200);
  assert.equal(sc.recordSplits, true);
});

test("chipper with cap", () => {
  const sc = parseWithRules(W(SAMPLE_DESCRIPTIONS["Event 2 — Chipper"].text, "TIME_CAP_REPS"));
  assert.equal(sc.timeCapSecs, 720);
  assert.equal(sc.totalReps, 150);
  assert.equal(sc.sections[0].rows[3].load, "60/40 kg");
});

test("AMRAP and max load", () => {
  const a = parseWithRules(W(SAMPLE_DESCRIPTIONS["Q1 — AMRAP 12"].text, "REPS"));
  assert.equal(a.format, "AMRAP"); assert.equal(a.timeCapSecs, 720); assert.equal(a.sections[0].rows.length, 3);
  assert.equal(parseWithRules(W("Find a 1RM clean", "LOAD")).format, "MAX_LOAD");
});

test("rounds for time", () => {
  const sc = parseWithRules(W("3 rounds for time:\n- 400m Run\n- 21 Kettlebell Swings (24/16 kg)\n- 12 Pull-ups"));
  assert.equal(sc.format, "ROUNDS_FOR_TIME"); assert.equal(sc.sections[0].repeat, 3); assert.equal(sc.totalReps, 99);
});

test("editable text round-trips", () => {
  const sc = parseWithRules(W("3 rounds for time:\n- 400m Run\n- 21 Kettlebell Swings (24/16 kg)"));
  const back = textToSections(scorecardToText(sc));
  assert.equal(back[0].repeat, 3);
  assert.deepEqual(back[0].rows, sc.sections[0].rows);
});

test("tiebreak line becomes the tiebreak, not a movement", () => {
  const sc = parseWithRules(W(SAMPLE_DESCRIPTIONS["Event 2 — Chipper"].text, "TIME_CAP_REPS"));
  assert.equal(sc.sections[0].rows.length, 5);
  assert.equal(sc.tiebreak, "Time at the end of the toes to bar");
});

test("lift workouts written as a sentence", () => {
  const pair = parseWithRules(W(SAMPLE_DESCRIPTIONS["Event 3 — Lift"].text, "LOAD"));
  assert.deepEqual(pair.sections[0].rows.map((r) => r.label), ["Partner A — Clean & Jerk", "Partner B — Clean & Jerk"]);
  assert.equal(pair.attempts, 3); assert.equal(pair.timeCapSecs, 360);
  const sn = parseWithRules(W(SAMPLE_DESCRIPTIONS["Q2 — 1RM Snatch"].text, "LOAD"));
  assert.equal(sn.sections[0].rows[0].label, "Snatch (squat or power)"); assert.equal(sn.attempts, 8); assert.equal(sn.timeCapSecs, 600);
});

test("pairs note picked up", () => {
  assert.ok(parseWithRules(W(SAMPLE_DESCRIPTIONS["Event 1 — Engine"].text)).teamNote?.includes("one athlete working at a time"));
});
