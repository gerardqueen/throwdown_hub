import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser, canAdminOrg } from "@/lib/auth";
import { ageOn } from "@/lib/format";

const csv = (v: unknown) => {
  const s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  const ev = await db.query.events.findFirst({ where: eq(schema.events.id, id) });
  if (!user || !ev || !(await canAdminOrg(user, ev.orgId))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const d = new URL(req.url).searchParams.get("d");
  const regs = await db.query.registrations.findMany({
    where: eq(schema.registrations.eventId, id),
    with: { division: true, gym: true, captain: true, members: { with: { user: true } } },
  });
  const header = ["registration_id", "status", "division", "team_name", "bib", "slot", "role", "first_name", "last_name", "email", "gender", "age_on_day", "phone", "nation", "gym", "instagram", "emergency_contact", "emergency_phone", "tshirt", "paid_gbp", "plan", "checked_in", "registered_at"];
  const rows: unknown[][] = [];
  for (const r of regs.filter((x) => !d || x.divisionId === d)) {
    const members = r.members.length ? r.members.sort((a, b) => a.slot - b.slot) : [];
    for (const m of members) {
      const u = m.user ?? (m.slot === 0 ? r.captain : null);
      rows.push([r.id, r.status, r.division.name, r.teamName, r.bib, m.slot + 1, m.slot === 0 ? "captain" : "member", u?.firstName ?? m.name, u?.lastName ?? "", m.email, u?.gender, ageOn(u?.dob, ev.startsAt), u?.phone, u?.nation, r.gym?.name, u?.instagram, u?.emergencyName, u?.emergencyPhone, m.slot === 0 ? r.tshirtSize : "", (r.amountPaidPence / 100).toFixed(2), r.plan, r.checkedInAt ? "yes" : "", r.createdAt]);
    }
  }
  const body = [header, ...rows].map((row) => row.map(csv).join(",")).join("\n");
  return new NextResponse(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${ev.slug}-entries.csv"` } });
}
