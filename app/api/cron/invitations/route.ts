import { NextResponse } from "next/server";
import { and, eq, gt, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { expireStale, runInvitations } from "@/lib/invitations";

export const dynamic = "force-dynamic";

// Runs daily at 06:00 (vercel.json — Vercel Hobby allows daily crons; switch to hourly on Pro). Expires unanswered invitations and cascades places down the leaderboard.
// Protect with CRON_SECRET: Vercel sends "Authorization: Bearer <CRON_SECRET>".
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const expired = await expireStale();
  // Re-run cascades for finals that haven't started yet and already have invitations out
  const live = await db.selectDistinct({ from: schema.invitations.fromEventId, to: schema.invitations.toEventId }).from(schema.invitations)
    .innerJoin(schema.events, eq(schema.events.id, schema.invitations.toEventId))
    .where(and(gt(schema.events.startsAt, new Date()), inArray(schema.invitations.status, ["EXPIRED", "DECLINED", "PENDING"])));
  let issued = 0;
  for (const p of live) issued += (await runInvitations(p.from, p.to)).issued;
  return NextResponse.json({ expired, issued, pairs: live.length });
}
