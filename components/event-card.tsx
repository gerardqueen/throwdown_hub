import Link from "next/link";
import { dateRange, money, monthDay } from "@/lib/format";
import { Chip } from "./ui";
import { regState } from "@/lib/reg-state";
export { regState };

export interface EventCardData {
  slug: string;
  name: string;
  kind: "ONLINE_QUALIFIER" | "IN_PERSON";
  entryMode: "OPEN" | "INVITE_ONLY";
  startsAt: Date;
  endsAt: Date;
  regClosesAt: Date | null;
  regOpensAt: Date | null;
  city: string | null;
  venue: string | null;
  isDemo?: boolean;
  series?: { name: string; accent: string } | null;
  divisions: { pricePence: number; teamSize: number }[];
}


export function EventCard({ e }: { e: EventCardData }) {
  const md = monthDay(e.startsAt);
  const prices = e.divisions.map((d) => d.pricePence).filter((p) => p > 0);
  const min = prices.length ? Math.min(...prices) : 0, max = prices.length ? Math.max(...prices) : 0;
  const teamSizes = [...new Set(e.divisions.map((d) => d.teamSize))].sort();
  const st = regState(e);
  const accent = e.series?.accent ?? "#FF5A1F";
  return (
    <Link href={`/events/${e.slug}`} className="group card relative flex gap-4 overflow-hidden p-4 transition hover:border-chalk-mute md:p-5" style={{ ["--accent" as string]: accent }}>
      <span className="absolute inset-y-0 left-0 w-1 bg-accent" />
      <div className="w-14 shrink-0 text-center">
        <div className="font-mono text-[11px] tracking-[.14em] text-chalk-dim">{md.mon}</div>
        <div className="font-display text-4xl font-black leading-none">{md.day}</div>
        <div className="font-mono text-[10px] text-chalk-mute">{md.year}</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-1.5">
          {e.series && <span className="font-mono text-[10px] uppercase tracking-[.16em] accent">{e.series.name}</span>}
          {e.isDemo && <Chip tone="warn">Sample data</Chip>}
        </div>
        <h3 className="h-display text-2xl leading-[.95] group-hover:text-white md:text-3xl">{e.name}</h3>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-chalk-dim">
          <span>{dateRange(e.startsAt, e.endsAt)}</span>
          <span>·</span>
          <span>{e.kind === "ONLINE_QUALIFIER" ? "Online — compete from your gym" : [e.venue, e.city].filter(Boolean).join(", ")}</span>
          <span>·</span>
          <span>{teamSizes.map((s) => (s === 1 ? "Individuals" : s === 2 ? "Pairs" : s === 3 ? "Threes" : `Teams of ${s}`)).join(" & ")}</span>
        </div>
      </div>
      <div className="hidden shrink-0 flex-col items-end justify-between text-right sm:flex">
        <Chip tone={st.tone}>{st.label}</Chip>
        <div className="font-display text-2xl font-black">{prices.length ? (min === max ? money(min) : `${money(min)}–${money(max)}`) : e.entryMode === "INVITE_ONLY" ? "" : "Free"}</div>
      </div>
    </Link>
  );
}
