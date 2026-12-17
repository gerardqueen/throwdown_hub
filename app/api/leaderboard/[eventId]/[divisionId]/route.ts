import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { divisionLeaderboard } from "@/lib/leaderboard";
import { currentUser, canAdminOrg } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ eventId: string; divisionId: string }> }) {
  const { eventId, divisionId } = await params;
  const ev = await db.query.events.findFirst({ where: eq(schema.events.id, eventId) });
  if (!ev || ev.status === "DRAFT") return NextResponse.json({ error: "not found" }, { status: 404 });
  const user = await currentUser();
  const admin = !!user && (await canAdminOrg(user, ev.orgId));
  if (!ev.leaderboardPublic && !admin) return NextResponse.json({ error: "hidden" }, { status: 403 });
  const data = await divisionLeaderboard(eventId, divisionId, { admin });
  // The public view is the same for every spectator, so let Vercel's edge serve it for a few
  // seconds instead of recalculating it for each phone polling every 20 s. The organiser view
  // (asked for with ?view=organiser) is never cached, so it can't be served to the public.
  const organiser = admin || new URL(req.url).searchParams.has("view");
  return NextResponse.json(data, { headers: { "Cache-Control": organiser ? "private, no-store" : "public, max-age=0, s-maxage=5, stale-while-revalidate=15" } });
}
