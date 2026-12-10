"use client";
import { useEffect, useMemo, useState } from "react";

type Cell = { workoutId: string; rank: number | null; points: number; display: string | null; tiebreakDisplay: string | null; provisional: boolean };
type Row = { entryId: string; name: string; subtitle?: string | null; rank: number | null; total: number; withdrawn: boolean; cells: Cell[] };
type W = { id: string; name: string };
export type LeaderboardData = { workouts: W[]; rows: Row[]; hiddenUntilDeadline: string[] };

export function LeaderboardTable({ initial, pollUrl, live, highlight, method }: { initial: LeaderboardData; pollUrl: string; live: boolean; highlight?: string[]; method: "RANK_POINTS" | "TABLE_POINTS" }) {
  const [data, setData] = useState(initial);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [updated, setUpdated] = useState<Date | null>(null);

  useEffect(() => setData(initial), [initial]);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(async () => {
      try {
        const r = await fetch(pollUrl, { cache: "no-store" });
        if (r.ok) { setData(await r.json()); setUpdated(new Date()); }
      } catch { /* offline — keep last data */ }
    }, 20000);
    return () => clearInterval(t);
  }, [live, pollUrl]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? data.rows.filter((r) => `${r.name} ${r.subtitle ?? ""}`.toLowerCase().includes(s)) : data.rows;
  }, [data.rows, q]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search athletes, teams or gyms" className="input max-w-xs" />
        <div className="font-mono text-[11px] uppercase tracking-[.14em] text-chalk-dim">
          {live && <span className="mr-3 inline-flex items-center gap-1.5 text-ok"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ok" />Live · auto-refresh</span>}
          {method === "RANK_POINTS" ? "Points = placing · lowest total wins" : "Points table · highest total wins"}
          {updated && <span className="ml-3">Updated {updated.toLocaleTimeString("en-GB")}</span>}
        </div>
      </div>
      <div className="overflow-x-auto border border-ink-600">
        <table className="table-th min-w-[640px]">
          <thead>
            <tr>
              <th className="w-12">#</th>
              <th>Athlete / team</th>
              <th className="w-20 text-right">Total</th>
              {data.workouts.map((w) => <th key={w.id} className="min-w-[120px]">{w.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const mine = highlight?.includes(r.entryId);
              return (
                <tr key={r.entryId} onClick={() => setOpen(open === r.entryId ? null : r.entryId)} className={`cursor-pointer ${mine ? "bg-[color:var(--accent)]/10" : ""} ${r.withdrawn ? "opacity-50" : ""}`}>
                  <td className="font-display text-2xl font-black">{r.withdrawn ? <span className="font-mono text-xs">WD</span> : r.rank}</td>
                  <td>
                    <div className="font-semibold uppercase tracking-wide">{r.name}{mine && <span className="ml-2 font-mono text-[10px] accent">YOU</span>}</div>
                    {r.subtitle && <div className="text-xs text-chalk-dim">{r.subtitle}</div>}
                  </td>
                  <td className="text-right font-display text-2xl font-black">{r.withdrawn ? "–" : r.total}</td>
                  {r.cells.map((c) => (
                    <td key={c.workoutId}>
                      {data.hiddenUntilDeadline.includes(c.workoutId) ? (
                        <span className="text-xs text-chalk-mute">Hidden until deadline</span>
                      ) : c.display ? (
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono text-xs text-chalk-dim">{c.rank ? `(${c.rank})` : ""}</span>
                          <span className="font-mono">{c.display}</span>
                          {c.tiebreakDisplay && <span className="font-mono text-[11px] text-chalk-mute">TB {c.tiebreakDisplay}</span>}
                          {c.provisional && <span title="Awaiting judge review" className="text-warn">•</span>}
                        </div>
                      ) : (
                        <span className="text-chalk-mute">{r.withdrawn ? "" : "—"}</span>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {data.rows.some((r) => r.cells.some((c) => c.provisional)) && <p className="mt-2 text-xs text-chalk-dim"><span className="text-warn">•</span> awaiting judge review — may change</p>}
    </div>
  );
}
