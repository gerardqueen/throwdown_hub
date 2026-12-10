import Link from "next/link";
import { notFound } from "next/navigation";
import { getEventBySlug } from "@/lib/queries";
import { currentUser, canAdminOrg } from "@/lib/auth";
import { Container, Chip } from "@/components/ui";
import { NavTabs } from "@/components/nav-tabs";
import { regState } from "@/lib/reg-state";
import { dateRange, fmtDateTime, money } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const e = await getEventBySlug((await params).slug);
  return { title: e?.name ?? "Event", description: e?.summary ?? undefined };
}

export default async function EventLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const e = await getEventBySlug(slug);
  if (!e) notFound();
  const user = await currentUser();
  const isAdmin = !!user && (await canAdminOrg(user, e.orgId));
  if (e.status === "DRAFT" && !isAdmin) notFound();

  const accent = e.series?.accent ?? e.org.brandColor ?? "#FF5A1F";
  const st = regState(e);
  const prices = e.divisions.map((d) => d.pricePence).filter((p) => p > 0);
  const min = prices.length ? Math.min(...prices) : 0, max = prices.length ? Math.max(...prices) : 0;
  const base = `/events/${e.slug}`;
  const tabs = [
    { href: base, label: "Overview", exact: true },
    { href: `${base}/divisions`, label: `Divisions (${e.divisions.length})` },
    ...(e.workouts.length ? [{ href: `${base}/workouts`, label: "Workouts" }] : []),
    { href: `${base}/schedule`, label: "Schedule" },
    ...(e.workouts.length ? [{ href: `${base}/leaderboard`, label: "Leaderboard" }] : []),
  ];

  return (
    <div style={{ ["--accent" as string]: accent }}>
      <section className="relative overflow-hidden border-b border-ink-600">
        <div className="absolute inset-0 opacity-[.07]" style={{ background: `radial-gradient(1200px 400px at 80% 0%, ${accent}, transparent)` }} />
        <div className="h-1.5 stripe" />
        <Container className="relative grid gap-8 py-10 md:grid-cols-[1fr_320px] md:py-14">
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {e.series && <Link href={`/series/${e.series.slug}`} className="font-mono text-[11px] uppercase tracking-[.18em] accent hover:underline">{e.series.name}</Link>}
              <Chip>{e.kind === "ONLINE_QUALIFIER" ? "Online qualifier" : "In person"}</Chip>
              {e.entryMode === "INVITE_ONLY" && <Chip tone="warn">Invite only</Chip>}
              {e.status === "DRAFT" && <Chip tone="bad">Draft — only organisers can see this</Chip>}
              {e.isDemo && <Chip tone="warn">Sample data</Chip>}
            </div>
            <h1 className="h-display text-5xl md:text-7xl">{e.name}</h1>
            <div className="mt-5 grid max-w-2xl gap-4 sm:grid-cols-2">
              <div className="border-l-2 border-accent pl-3">
                <div className="eyebrow">When</div>
                <div className="font-semibold">{dateRange(e.startsAt, e.endsAt)}</div>
              </div>
              <div className="border-l-2 border-accent pl-3">
                <div className="eyebrow">Where</div>
                <div className="font-semibold">{e.kind === "ONLINE_QUALIFIER" ? "Online — compete from your gym" : [e.venue, e.address, e.city].filter(Boolean).join(", ")}</div>
              </div>
            </div>
            {isAdmin && <Link href={`/admin/events/${e.id}`} className="btn-ghost btn-sm mt-6">Manage event</Link>}
          </div>

          <aside className="card self-start p-5">
            <div className="font-display text-4xl font-black">{prices.length ? (min === max ? money(min) : `${money(min)}–${money(max)}`) : e.entryMode === "INVITE_ONLY" ? "By invitation" : "Free"}</div>
            {e.divisions.some((d) => d.instalmentCount) && <div className="mt-1 text-xs text-chalk-dim">or pay in instalments</div>}
            <div className="mt-3"><Chip tone={st.tone}>{st.label}</Chip></div>
            {st.open ? (
              <Link href={`${base}/register`} className="btn-primary mt-4 w-full">Register</Link>
            ) : e.entryMode === "INVITE_ONLY" && e.endsAt > new Date() ? (
              <Link href="/dashboard?tab=invitations" className="btn-ghost mt-4 w-full">Check my invitations</Link>
            ) : e.workouts.length ? (
              <Link href={`${base}/leaderboard`} className="btn-ghost mt-4 w-full">Leaderboard</Link>
            ) : null}
            <dl className="mt-5 space-y-2 border-t border-ink-600 pt-4 text-xs">
              {e.regClosesAt && <div className="flex justify-between gap-2"><dt className="text-chalk-dim">Registration closes</dt><dd className="text-right">{fmtDateTime(e.regClosesAt)}</dd></div>}
              <div className="flex justify-between gap-2"><dt className="text-chalk-dim">Organiser</dt><dd><a href={`mailto:${e.org.contactEmail}`} className="hover:underline">{e.org.name}</a></dd></div>
            </dl>
            <p className="mt-4 text-[11px] leading-relaxed text-chalk-mute">{e.refundPolicy}</p>
          </aside>
        </Container>
        <Container><NavTabs items={tabs} /></Container>
      </section>
      <Container className="py-8">{children}</Container>
    </div>
  );
}
