import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Container } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/admin");
  const isStaff = user.role === "SUPERADMIN" || user.memberships.length > 0;
  if (!isStaff) redirect("/organisers");
  const canAdmin = user.role === "SUPERADMIN" || user.memberships.some((m) => m.role !== "JUDGE");
  return (
    <div>
      <div className="border-b border-ink-600 bg-ink-800">
        <Container className="flex h-11 items-center gap-6 overflow-x-auto text-[11px] font-bold uppercase tracking-[.14em] text-chalk-dim">
          <span className="text-signal">Organiser</span>
          {canAdmin && <Link href="/admin" className="hover:text-chalk">Events</Link>}
          <Link href="/judge" className="hover:text-chalk">Judging</Link>
          {canAdmin && <Link href="/admin/settings" className="hover:text-chalk">Settings</Link>}
        </Container>
      </div>
      {canAdmin ? children : <Container className="py-10 text-sm text-chalk-dim">You're a judge — head to <Link href="/judge" className="accent underline">Judging</Link>.</Container>}
    </div>
  );
}
