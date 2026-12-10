import Link from "next/link";
import { requireEventAdmin } from "@/lib/auth";
import { Container, Chip } from "@/components/ui";
import { NavTabs } from "@/components/nav-tabs";
import { dateRange } from "@/lib/format";

export default async function EventAdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event } = await requireEventAdmin(id);
  const base = `/admin/events/${id}`;
  const tabs = [
    { href: base, label: "Details", exact: true },
    { href: `${base}/divisions`, label: "Divisions" },
    { href: `${base}/workouts`, label: "Workouts" },
    { href: `${base}/registrations`, label: "Entries" },
    { href: `${base}/scores`, label: "Scores" },
    { href: `${base}/heats`, label: event.kind === "IN_PERSON" ? "Heats & schedule" : "Schedule" },
    { href: `${base}/invitations`, label: "Invitations" },
    { href: `${base}/codes`, label: "Codes & gyms" },
  ];
  return (
    <div>
      <Container className="pt-8">
        <Link href={`/admin?org=${event.orgId}`} className="font-mono text-xs uppercase tracking-[.14em] text-chalk-dim hover:text-chalk">← All events</Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="h-display text-4xl md:text-5xl">{event.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-chalk-dim">
              {dateRange(event.startsAt, event.endsAt)}
              <Chip tone={event.status === "PUBLISHED" ? "ok" : event.status === "DRAFT" ? "warn" : "neutral"}>{event.status.toLowerCase()}</Chip>
              <Chip>{event.kind === "ONLINE_QUALIFIER" ? "Online qualifier" : "In person"}</Chip>
              {event.entryMode === "INVITE_ONLY" && <Chip tone="warn">Invite only</Chip>}
            </div>
          </div>
          <Link href={`/events/${event.slug}`} className="btn-ghost btn-sm">View public page ↗</Link>
        </div>
        <div className="mt-6"><NavTabs items={tabs} /></div>
      </Container>
      <Container className="py-8">{children}</Container>
    </div>
  );
}
