/* eslint-disable @next/next/no-img-element */
import type { Scorecard, ScorecardRow } from "@/lib/scorecard/types";

export interface SheetEntry {
  name?: string | null;       // athlete or team
  members?: string[];         // team member names
  athlete?: string | null;    // the individual this card is for (team qualifiers)
  division?: string | null;
  heat?: string | null;
  heatTime?: string | null;
  lane?: number | null;
  bib?: number | null;
}

const fmtCap = (s: number | null) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : null);
const unitLabel = (r: ScorecardRow) => (r.amount == null ? "" : `${r.amount}${r.unit === "reps" ? "" : r.unit === "m" ? " m" : r.unit === "cal" ? " cal" : r.unit === "sec" ? " s" : r.unit === "kg" ? " kg" : ""}`);
const counts = (r: ScorecardRow) => (r.unit === "reps" || r.unit === "cal") && !!r.amount;

/** Tally boxes for a row: one per rep up to 30, otherwise boxes of 5 or 10. */
function Tally({ r }: { r: ScorecardRow }) {
  if (!counts(r)) return <span className="inline-block h-5 w-5 border-[1.5px] border-black" title="Complete" />;
  const n = r.amount!;
  const per = n <= 30 ? 1 : n <= 150 ? 5 : 10;
  const boxes = Math.ceil(n / per);
  return (
    <div className="flex flex-wrap items-center gap-[3px]">
      {Array.from({ length: boxes }, (_, i) => (
        <span key={i} className={`inline-flex items-center justify-center border border-black text-[7px] leading-none text-black/60 ${per === 1 ? "h-3.5 w-3.5" : "h-4 min-w-[22px] px-0.5"}`}>
          {per === 1 ? "" : Math.min(n, (i + 1) * per)}
        </span>
      ))}
    </div>
  );
}

function Box({ label, value, wide = false, tall = false }: { label: string; value?: string | number | null; wide?: boolean; tall?: boolean }) {
  return (
    <div className={`border border-black px-2 py-1 ${wide ? "col-span-2" : ""} ${tall ? "min-h-[46px]" : "min-h-[38px]"}`}>
      <div className="text-[8px] font-bold uppercase tracking-[.12em] text-black/60">{label}</div>
      <div className="text-[13px] font-bold leading-tight">{value ?? ""}</div>
    </div>
  );
}

export function ScorecardSheet({ sc, eventName, logoUrl, entry = {}, accent = "#2F91F5" }: { sc: Scorecard; eventName: string; logoUrl?: string | null; entry?: SheetEntry; accent?: string }) {
  const cap = fmtCap(sc.timeCapSecs);

  return (
    <article className="scorecard-sheet relative mx-auto flex w-[210mm] min-h-[297mm] flex-col bg-white p-[10mm] font-sans text-black shadow-2xl print:shadow-none">
      <div className="absolute inset-x-0 top-0 h-[4mm]" style={{ background: accent }} />

      {/* Header */}
      <header className="flex items-start justify-between gap-4 border-b-2 border-black pb-3">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[.18em] text-black/60">{eventName} · Judge scorecard</div>
          <h1 className="font-display text-[34px] font-black uppercase leading-[.9]">{sc.title}</h1>
          <div className="mt-1 text-[12px] font-semibold">{sc.summary}{cap && !/cap|amrap|emom|window|min/i.test(sc.summary) ? ` · Cap ${cap}` : ""}</div>
        </div>
        {logoUrl && <img src={logoUrl} alt="" className="h-[22mm] w-[22mm] shrink-0 object-cover" />}
      </header>

      {/* Entry */}
      <section className="mt-3 grid grid-cols-6 gap-1.5">
        <div className="col-span-3"><Box label={entry.athlete ? "Athlete" : "Athlete / team"} value={entry.athlete ?? entry.name} tall /></div>
        <div className="col-span-3"><Box label="Division" value={entry.division} tall /></div>
        <Box label="Heat" value={entry.heat?.replace(/^.*— /, "")} />
        <Box label="Start" value={entry.heatTime} />
        <Box label="Lane" value={entry.lane} />
        <Box label="Bib" value={entry.bib} />
        <div className="col-span-2"><Box label="Judge" /></div>
      </section>
      {entry.athlete && entry.name && <div className="mt-1 text-[10px]">Team: <b>{entry.name}</b> — each athlete's score counts towards the team total.</div>}
      {!entry.athlete && entry.members && entry.members.length > 1 && <div className="mt-1 text-[10px]">Team: {entry.members.join(" · ")}</div>}

      {/* Notes */}
      {(sc.teamNote || sc.divisionNotes.length > 0) && (
        <section className="mt-3 space-y-0.5 border-l-4 pl-2 text-[10px] leading-snug" style={{ borderColor: accent }}>
          {sc.teamNote && <div><b>Team:</b> {sc.teamNote}</div>}
          {sc.divisionNotes.map((d, i) => <div key={i}><b>{d.division}:</b> {d.note}</div>)}
        </section>
      )}

      {/* Body */}
      <section className="mt-4 flex-1">
        {(sc.format === "FOR_TIME" || sc.format === "OTHER") && <ChipperTable sc={sc} />}
        {sc.format === "ROUNDS_FOR_TIME" && <RoundsGrid sc={sc} />}
        {sc.format === "AMRAP" && <AmrapGrid sc={sc} />}
        {sc.format === "EMOM" && <EmomTable sc={sc} />}
        {sc.format === "MAX_LOAD" && <AttemptsTable sc={sc} />}
        <div className="mt-4 min-h-[22mm] border border-black/40 px-2 py-1">
          <div className="text-[8px] font-bold uppercase tracking-[.12em] text-black/50">Judge notes — no-reps, warnings, equipment issues</div>
        </div>
      </section>

      {/* Score */}
      <footer className="mt-4 border-t-2 border-black pt-3">
        <div className="mb-2 text-[10px]"><b>Record:</b> {sc.scoreInstructions}{sc.tiebreak ? ` · Tiebreak: ${sc.tiebreak}` : ""}</div>
        <div className="grid grid-cols-4 gap-1.5">
          {sc.format === "AMRAP" ? (
            <>
              <Box label="Rounds completed" />
              <Box label="+ Extra reps" />
              <div className="col-span-2"><Box label="Total reps (score)" /></div>
            </>
          ) : sc.format === "MAX_LOAD" ? (
            <div className="col-span-4"><Box label={sc.sections.flatMap((x) => x.rows).length > 1 ? "Score (kg) — best lifts added together" : "Best successful lift (kg)"} tall /></div>
          ) : (
            cap ? (
              <>
                <Box label="Finish time" value="     :" />
                <Box label={`At ${cap} cap: reps done`} />
                <Box label={sc.totalReps ? `Score: CAP + (${sc.totalReps} − reps done)` : "Score: CAP +"} />
                <Box label={sc.tiebreak ? "Tiebreak time" : "Penalties / no reps"} />
              </>
            ) : (
              <>
                <div className="col-span-2"><Box label="Finish time (score)" value="     :" tall /></div>
                <Box label={sc.tiebreak ? "Tiebreak time" : "Time penalties"} tall />
                <Box label="Did not finish? Last station reached" tall />
              </>
            )
          )}
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          <Box label="Judge name" tall />
          <Box label="Judge signature" tall />
          <Box label="Athlete signature (I agree this score)" tall />
        </div>
        <div className="mt-2 flex justify-between text-[8px] uppercase tracking-[.12em] text-black/50">
          <span>Throwdown Hub</span>
          <span>Entered by ______ · Time ______</span>
        </div>
      </footer>
    </article>
  );
}

function ChipperTable({ sc }: { sc: Scorecard }) {
  let running = 0, i = 0;
  return (
    <div className="space-y-3">
      {sc.sections.map((s, si) => (
        <table key={si} className="w-full border-collapse text-[11px]">
          {s.name && <caption className="mb-1 text-left text-[10px] font-bold uppercase tracking-[.14em]">{s.name}</caption>}
          <thead>
            <tr className="border-b border-black text-left text-[8px] uppercase tracking-[.12em] text-black/60">
              <th className="w-6 py-1">#</th><th className="py-1">Movement</th><th className="w-16 py-1">Target</th><th className="py-1">Tally</th>
              <th className="w-14 py-1 text-right">Reps so far</th>{sc.recordSplits && <th className="w-16 py-1 text-right">Split</th>}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: s.repeat }).flatMap((_, rep) => s.rows.map((r, ri) => {
              if (counts(r)) running += r.amount!;
              i++;
              return (
                <tr key={`${rep}-${ri}`} className="border-b border-black/25 align-middle">
                  <td className="py-1.5 font-bold">{i}</td>
                  <td className="py-1.5 pr-2"><div className="font-semibold leading-tight">{r.label}</div>{(r.load || r.note) && <div className="text-[9px] text-black/60">{[r.load, r.note].filter(Boolean).join(" · ")}</div>}</td>
                  <td className="py-1.5 font-bold">{unitLabel(r)}</td>
                  <td className="py-1.5"><Tally r={r} /></td>
                  <td className="py-1.5 text-right font-mono text-[10px]">{counts(r) ? running : "—"}</td>
                  {sc.recordSplits && <td className="py-1.5"><div className="ml-auto h-5 w-14 border border-black" /></td>}
                </tr>
              );
            }))}
          </tbody>
        </table>
      ))}
      {allTallyHint(sc)}
    </div>
  );
}

function allTallyHint(sc: Scorecard) {
  const big = sc.sections.some((s) => s.rows.some((r) => counts(r) && r.amount! > 30));
  return big ? <p className="text-[9px] text-black/60">Tally boxes for big sets count in 5s (or 10s over 150) — the number in each box is the running count for that movement.</p> : null;
}

function RoundsGrid({ sc }: { sc: Scorecard }) {
  return (
    <div className="space-y-3">
      {sc.sections.map((s, si) => {
        const perRound = s.rows.reduce((a, r) => a + (counts(r) ? r.amount! : 0), 0);
        return (
          <table key={si} className="w-full border-collapse text-[11px]">
            <caption className="mb-1 text-left text-[10px] font-bold uppercase tracking-[.14em]">{s.name ?? ""}{s.repeat > 1 ? `${s.name ? " · " : ""}${s.repeat} rounds` : ""}</caption>
            <thead>
              <tr className="border-b border-black text-[8px] uppercase tracking-[.12em] text-black/60">
                <th className="py-1 text-left">Movement</th><th className="w-14 py-1 text-left">Each round</th>
                {Array.from({ length: s.repeat }, (_, r) => <th key={r} className="w-9 py-1">R{r + 1}</th>)}
              </tr>
            </thead>
            <tbody>
              {s.rows.map((r, ri) => (
                <tr key={ri} className="border-b border-black/25">
                  <td className="py-1.5 pr-2"><div className="font-semibold leading-tight">{r.label}</div>{r.load && <div className="text-[9px] text-black/60">{r.load}</div>}</td>
                  <td className="py-1.5 font-bold">{unitLabel(r)}</td>
                  {Array.from({ length: s.repeat }, (_, k) => <td key={k} className="py-1.5"><div className="mx-auto h-5 w-5 border-[1.5px] border-black" /></td>)}
                </tr>
              ))}
              {perRound > 0 && (
                <tr className="text-[9px] text-black/60">
                  <td className="py-1" colSpan={2}>Reps after round</td>
                  {Array.from({ length: s.repeat }, (_, k) => <td key={k} className="py-1 text-center font-mono">{perRound * (k + 1)}</td>)}
                </tr>
              )}
            </tbody>
          </table>
        );
      })}
    </div>
  );
}

function AmrapGrid({ sc }: { sc: Scorecard }) {
  const rows = sc.sections.flatMap((s) => s.rows);
  const perRound = rows.reduce((a, r) => a + (counts(r) ? r.amount! : 0), 0);
  const nRounds = Math.min(20, Math.max(8, sc.timeCapSecs ? Math.ceil(sc.timeCapSecs / 60) + 2 : 12));
  return (
    <table className="w-full border-collapse text-[11px]">
      <thead>
        <tr className="border-b border-black text-[8px] uppercase tracking-[.12em] text-black/60">
          <th className="w-14 py-1 text-left">Round</th>
          {rows.map((r, i) => <th key={i} className="py-1 text-left normal-case tracking-normal"><div className="text-[10px] font-bold text-black">{unitLabel(r)} {r.label}</div>{r.load && <div className="text-[9px] font-normal">{r.load}</div>}</th>)}
          <th className="w-16 py-1 text-right">Reps at end</th>
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: nRounds }, (_, k) => (
          <tr key={k} className="border-b border-black/25">
            <td className="py-1 font-bold">{k + 1}</td>
            {rows.map((_, i) => <td key={i} className="py-1"><div className="h-4 w-4 border-[1.5px] border-black" /></td>)}
            <td className="py-1 text-right font-mono text-[10px]">{perRound ? perRound * (k + 1) : ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function EmomTable({ sc }: { sc: Scorecard }) {
  const rows = sc.sections.flatMap((s) => s.rows);
  const minutes = Math.max(1, Math.round((sc.timeCapSecs ?? rows.length * 60) / 60));
  return (
    <table className="w-full border-collapse text-[11px]">
      <thead><tr className="border-b border-black text-left text-[8px] uppercase tracking-[.12em] text-black/60"><th className="w-14 py-1">Minute</th><th className="py-1">Work</th><th className="w-16 py-1">Done</th><th className="w-20 py-1">Reps</th></tr></thead>
      <tbody>
        {Array.from({ length: minutes }, (_, m) => {
          const r = rows[m % Math.max(1, rows.length)];
          return (
            <tr key={m} className="border-b border-black/25">
              <td className="py-1.5 font-bold">{m + 1}</td>
              <td className="py-1.5">{r ? `${unitLabel(r)} ${r.label}${r.load ? ` (${r.load})` : ""}` : ""}</td>
              <td className="py-1.5"><div className="h-5 w-5 border-[1.5px] border-black" /></td>
              <td className="py-1.5"><div className="h-5 w-16 border border-black" /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function AttemptsTable({ sc }: { sc: Scorecard }) {
  const n = sc.attempts ?? 3;
  const lifts = sc.sections.flatMap((s) => s.rows);
  return (
    <div className="space-y-4">
      {(lifts.length ? lifts : [null]).map((lift, li) => (
        <div key={li}>
          {lift && <div className="mb-1 text-[12px]"><b>{lift.label}</b>{lift.load ? ` · ${lift.load}` : ""}{lift.note ? ` · ${lift.note}` : ""}</div>}
          <table className="w-full border-collapse text-[11px]">
            <thead><tr className="border-b border-black text-left text-[8px] uppercase tracking-[.12em] text-black/60"><th className="w-16 py-1">Attempt</th><th className="py-1">Weight (kg)</th><th className="w-20 py-1">Good lift</th><th className="w-20 py-1">No lift</th><th className="py-1">Reason</th></tr></thead>
            <tbody>
              {Array.from({ length: n }, (_, k) => (
                <tr key={k} className="border-b border-black/25">
                  <td className="py-1.5 font-bold">{k + 1}</td>
                  <td className="py-1.5"><div className="h-6 w-28 border border-black" /></td>
                  <td className="py-1.5"><div className="h-5 w-5 border-[1.5px] border-black" /></td>
                  <td className="py-1.5"><div className="h-5 w-5 border-[1.5px] border-black" /></td>
                  <td className="py-1.5"><div className="h-6 w-full border-b border-black" /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {lifts.length > 1 && <div className="mt-1 flex justify-end text-[10px]"><span className="border border-black px-2 py-0.5">Best: ______ kg</span></div>}
        </div>
      ))}
    </div>
  );
}
