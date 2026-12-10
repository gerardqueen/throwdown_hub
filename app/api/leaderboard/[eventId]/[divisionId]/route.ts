import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { divisionLeaderboard } from "@/lib/leaderboard";
import { currentUser, canAdminOrg } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ eventId: string; divisionId: string }> }) {
  const { eventId, divisionId } = await params;
  const ev = await db.query.events.findFirst({ where: eq(schema.events.id, eventId) });
  if (!ev || ev.status === "DRAFT") return NextResponse.json({ error: "not found" }, { status: 404 });
  const user = await currentUser();
  const admin = !!user && (await canAdminOrg(user, ev.orgId));
  if (!ev.leaderboardPublic && !admin) return NextResponse.json({ error: "hidden" }, { status: 403 });
  const data = await divisionLeaderboard(eventId, divisionId, { admin });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
