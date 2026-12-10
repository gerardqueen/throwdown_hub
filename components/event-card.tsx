import Link from "next/link";
import Image from "next/image";
import { dateRange, money, monthDay } from "@/lib/format";
import { regState } from "@/lib/reg-state";
import { DEFAULT_EVENT_IMAGE } from "@/db/brand";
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
  heroImageUrl?: string | null;
  series?: { name: string; accent: string; imageUrl?: string | null } | null;
  divisions: { pricePence: number; teamSize: number }[];
}

const toneCls = {
  ok: "bg-ok text-ink",
  warn: "bg-warn text-ink",
  bad: "bg-bad text-white",
  neutral: "bg-ink/80 text-chalk",
} as const;

export const eventImage = (e: Pick<EventCardData, "heroImageUrl" | "series">) => e.heroImageUrl || e.series?.imageUrl || DEFAULT_EVENT_IMAGE;

export function EventGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}

export function EventCard({ e, priority = false }: { e: EventCardData; priority?: boolean }) {
  const md = monthDay(e.startsAt);
  const prices = e.divisions.map((d) => d.pricePence).filter((p) => p > 0);
  const min = prices.length ? Math.min(...prices) : 0, max = prices.length ? Math.max(...prices) : 0;
  const teamSizes = [...new Set(e.divisions.map((d) => d.teamSize))].sort();
  const st = regState(e);
  const accent = e.series?.accent ?? "#2F91F5";
  const where = e.kind === "ONLINE_QUALIFIER" ? "Online" : e.city || e.venue || "";
  const price = prices.length ? (min === max ? money(min) : `From ${money(min)}`) : e.entryMode === "INVITE_ONLY" ? "Invite only" : "Free";

  return (
    <Link href={`/events/${e.slug}`} className="group relative flex flex-col overflow-hidden border border-ink-600 bg-ink-800 transition hover:-translate-y-0.5 hover:border-[color:var(--accent)] hover:shadow-[0_12px_40px_-12px_var(--accent)]" style={{ ["--accent" as string]: accent }}>
      <div className="relative aspect-[1080/495] overflow-hidden bg-ink-700">
        <Image src={eventImage(e)} alt={e.name} fill priority={priority} sizes="(min-width:1024px) 400px, (min-width:640px) 50vw, 100vw" className="object-cover transition duration-500 group-hover:scale-[1.04]" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
        <div className="absolute left-3 top-3 flex flex-col items-center bg-chalk px-2.5 py-1.5 leading-none text-ink shadow-lg">
          <span className="font-mono text-[10px] font-medium tracking-[.14em]">{md.mon}</span>
          <span className="font-display text-2xl font-black">{md.day}</span>
          <span className="font-mono text-[9px] text-ink/60">{md.year}</span>
        </div>
        <span className={`absolute right-3 top-3 px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[.12em] ${toneCls[st.tone]}`}>{st.label}</span>
        {e.isDemo && <span className="absolute bottom-3 left-3 bg-warn px-2 py-0.5 font-mono text-[10px] uppercase tracking-[.12em] text-ink">Sample data</span>}
      </div>
      <div className="flex flex-1 flex-col p-4">
        {e.series && <div className="font-mono text-[10px] uppercase tracking-[.18em] accent">{e.series.name}</div>}
        <h3 className="h-display mt-1 text-[1.65rem] leading-[.95] group-hover:text-white">{e.name}</h3>
        <div className="mt-2 text-xs text-chalk-dim">{dateRange(e.startsAt, e.endsAt)}{where ? ` · ${where}` : ""}</div>
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <span className="text-[11px] uppercase tracking-[.1em] text-chalk-mute">{teamSizes.map((s) => (s === 1 ? "Individuals" : s === 2 ? "Pairs" : s === 3 ? "Threes" : `Teams of ${s}`)).join(" · ")}</span>
          <span className="font-display text-2xl font-black">{price}</span>
        </div>
      </div>
      <span className="absolute inset-x-0 bottom-0 h-1 origin-left scale-x-0 bg-accent transition duration-300 group-hover:scale-x-100" />
    </Link>
  );
}
